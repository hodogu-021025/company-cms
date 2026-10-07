package com.company.cms.domain.attendance.service;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.attendance.AttendanceRules;
import com.company.cms.domain.attendance.dto.CorrectionDtos;
import com.company.cms.domain.attendance.dto.TeamRecordRow;
import com.company.cms.domain.attendance.event.CorrectionDecidedEvent;
import com.company.cms.domain.attendance.entity.AttendanceCorrection;
import com.company.cms.domain.attendance.entity.AttendanceRecord;
import com.company.cms.domain.attendance.entity.CorrectionStatus;
import com.company.cms.domain.attendance.repository.AttendanceCorrectionRepository;
import com.company.cms.domain.attendance.repository.AttendanceRecordRepository;
import com.company.cms.domain.notification.entity.NotificationType;
import com.company.cms.domain.notification.service.NotificationService;
import com.company.cms.domain.stream.event.IntranetStreamEvent;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import com.company.cms.domain.user.service.UserDepartmentLookup;
import com.company.cms.domain.user.service.UserJoinDateLookup;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

// 근태 정정 요청: 직원이 출퇴근을 못 찍었거나 잘못 찍은 날의 시각을 고쳐 달라고 요청하면,
// 같은 부서 팀장이나 관리자가 승인·반려한다. 승인되면 그 날 기록을 만들거나 고치고 지각·조퇴를 다시 판정한다.
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AttendanceCorrectionService {

    public static final String PAGE_LINK = "/intranet/attendance";
    static final String DUPLICATE_MESSAGE = "이 날짜에 처리 중인 정정 요청이 있습니다.";
    static final String NOT_YET_MESSAGE = "아직 지나지 않은 시각으로는 정정할 수 없습니다.";
    public static final String TOO_OLD_MESSAGE = "지난달 1일 이전 기록은 정정할 수 없습니다.";
    static final String CHANGED_MESSAGE = "요청 뒤에 그 날 기록이 바뀌어 적용할 수 없습니다. 반려해 주세요.";

    private final AttendanceCorrectionRepository correctionRepository;
    private final AttendanceRecordRepository recordRepository;
    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final UserDepartmentLookup departmentLookup;
    private final UserJoinDateLookup joinDateLookup;
    private final NotificationService notificationService;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;
    private final com.company.cms.domain.leave.repository.LeaveRequestRepository leaveRepository;

    @Transactional
    public CorrectionDtos.Response create(Long userId, CorrectionDtos.CreateRequest request) {
        if (request == null || request.workDate() == null) {
            throw new IllegalArgumentException("정정할 날짜를 입력해 주세요.");
        }
        String reason = clean(request.reason());
        if (reason == null) throw new IllegalArgumentException("정정 사유를 입력해 주세요.");
        if (reason.length() > AttendanceCorrection.MAX_REASON) {
            throw new IllegalArgumentException("정정 사유는 " + AttendanceCorrection.MAX_REASON + "자 이하로 입력해 주세요.");
        }
        LocalDate workDate = request.workDate();
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDate today = now.toLocalDate();
        if (workDate.isAfter(today)) throw new IllegalArgumentException("앞으로 올 날짜는 정정할 수 없습니다.");
        // 급여 마감을 넘긴 기록은 고치지 않는다: 이번 달과 지난달까지만
        if (workDate.isBefore(oldestCorrectable(today))) throw new IllegalArgumentException(TOO_OLD_MESSAGE);
        if (workDate.isBefore(joinDateLookup.joinedOn(userId))) throw new IllegalArgumentException("입사 전 날짜는 정정할 수 없습니다.");
        if (correctionRepository.existsByUserIdAndWorkDateAndStatus(userId, workDate, CorrectionStatus.PENDING)) {
            throw new IllegalArgumentException(DUPLICATE_MESSAGE);
        }
        AttendanceRecord current = recordRepository.findByUserIdAndWorkDate(userId, workDate).orElse(null);
        boolean overtimeOnly = current != null && current.isOvertimeOnly();

        LocalDateTime overtimeEnd = request.overtimeEnd() == null ? null : workDate.atTime(request.overtimeEnd());
        if (overtimeEnd != null) {
            checkOvertimeEnd(current, overtimeEnd);
            if (overtimeEnd.isAfter(now)) throw new IllegalArgumentException(NOT_YET_MESSAGE);
        }

        LocalDateTime clockIn = null;
        LocalDateTime clockOut = null;
        if (overtimeOnly) {
            // 초과 근무만 한 날은 출퇴근이 없어 초과 근무 종료만 고친다
            if (overtimeEnd == null) throw new IllegalArgumentException("초과 근무 종료 시각을 입력해 주세요.");
        } else {
            if (request.clockIn() == null) throw new IllegalArgumentException("출근 시각을 입력해 주세요.");
            if (request.clockOut() == null && !workDate.equals(today)) throw new IllegalArgumentException("퇴근 시각을 입력해 주세요.");
            clockIn = workDate.atTime(request.clockIn());
            clockOut = request.clockOut() == null ? null : workDate.atTime(request.clockOut());
            if (clockOut != null && !clockOut.isAfter(clockIn)) throw new IllegalArgumentException("퇴근 시각은 출근 시각보다 늦어야 합니다.");
            if (clockIn.isAfter(now) || (clockOut != null && clockOut.isAfter(now))) throw new IllegalArgumentException(NOT_YET_MESSAGE);
            checkAgainst(current, clockIn, clockOut);
        }
        if (current != null) {
            boolean sameClock = overtimeOnly || (current.getClockIn().equals(clockIn)
                    && Objects.equals(clockOut == null ? current.getClockOut() : clockOut, current.getClockOut()));
            boolean sameOvertime = overtimeEnd == null || overtimeEnd.equals(current.getOvertimeEnd());
            if (sameClock && sameOvertime) throw new IllegalArgumentException("지금 기록과 같은 시각입니다.");
        }

        User user = userRepository.getReferenceById(userId);
        AttendanceCorrection saved;
        try {
            // 같은 날짜의 대기 요청이 동시에 들어오면 앱의 중복 검사를 둘 다 통과할 수 있어, DB 유니크(대기일 때만 값이 있는 열)가 막는다
            saved = correctionRepository.saveAndFlush(new AttendanceCorrection(user, workDate, clockIn, clockOut, overtimeEnd, reason));
        } catch (org.springframework.dao.DataIntegrityViolationException e) {
            throw new IllegalArgumentException(DUPLICATE_MESSAGE);
        }
        publishToWatchers(userId);
        return CorrectionDtos.Response.of(saved, current, false);
    }

    // 내 요청 (최근 순, 10개씩)
    public PageResponse<CorrectionDtos.Response> mine(Long userId, int page, int size) {
        var result = correctionRepository.findMine(userId, PageRequest.of(Math.max(0, page), Math.clamp(size, 1, 50)));
        return PageResponse.from(result, c -> CorrectionDtos.Response.of(c, null, false));
    }

    @Transactional
    public void cancel(Long userId, Long id) {
        AttendanceCorrection correction = correctionRepository.findDetail(id)
                .orElseThrow(() -> new EntityNotFoundException("정정 요청을 찾을 수 없습니다."));
        if (!correction.getUser().getId().equals(userId)) throw new AccessDeniedException("본인이 요청한 정정만 취소할 수 있습니다.");
        correction.cancel();
        publishToWatchers(userId);
    }

    // 결정할 요청: 팀장은 같은 부서 사람의 것, 관리자는 전부 (본인 것은 빼고). 지금 기록을 함께 보여 준다
    public List<CorrectionDtos.Response> approvals(AuthenticatedUser me) {
        List<AttendanceCorrection> pending;
        if (me.isAdmin()) {
            pending = correctionRepository.findAllPending(me.userId());
        } else if (me.isManager()) {
            String department = departmentLookup.departmentOf(me.userId());
            pending = department == null ? List.of() : correctionRepository.findPendingInDepartment(department, me.userId());
        } else {
            throw new AccessDeniedException("팀장과 관리자만 정정 요청을 처리할 수 있습니다.");
        }
        if (pending.isEmpty()) return List.of();
        // 지금 기록: 요청한 사람들의 해당 기간 기록을 한 번에 읽어 (사람, 날짜) 로 찾는다
        Set<Long> ids = pending.stream().map(c -> c.getUser().getId()).collect(Collectors.toSet());
        LocalDate from = pending.stream().map(AttendanceCorrection::getWorkDate).min(LocalDate::compareTo).orElseThrow();
        LocalDate to = pending.stream().map(AttendanceCorrection::getWorkDate).max(LocalDate::compareTo).orElseThrow();
        Map<String, TeamRecordRow> records = recordRepository.findRowsBetween(ids, from, to).stream()
                .collect(Collectors.toMap(r -> r.userId() + "/" + r.workDate(), Function.identity()));
        return pending.stream()
                .map(c -> CorrectionDtos.Response.of(c, records.get(c.getUser().getId() + "/" + c.getWorkDate()), true))
                .toList();
    }

    @Transactional
    public CorrectionDtos.Response approve(AuthenticatedUser me, Long id, String note) {
        AttendanceCorrection correction = loadForDecision(me, id);
        AttendanceRecord record = recordRepository.findByUserIdAndWorkDate(correction.getUser().getId(), correction.getWorkDate()).orElse(null);
        // 덮어쓰기 전 값을 남긴다 (엔티티는 아래에서 바뀌므로 지금 값을 복사해 둔다)
        TeamRecordRow before = record == null ? null : new TeamRecordRow(correction.getUser().getId(), record.getWorkDate(),
                record.getClockIn(), record.getClockOut(), record.getOvertimeStart(), record.getOvertimeEnd(), record.getStatus(), record.getNote());
        // 요청 뒤에 기록이 바뀌었을 수 있어 결정할 때 다시 본다
        if (correction.getOvertimeEnd() != null) checkOvertimeEnd(record, correction.getOvertimeEnd());
        if (correction.getClockIn() == null) {
            // 초과 근무만 한 날의 요청: 그 날이 여전히 초과 근무만 한 날이어야 한다
            if (record == null || !record.isOvertimeOnly()) throw new IllegalArgumentException(CHANGED_MESSAGE);
        } else {
            if (record != null && record.isOvertimeOnly()) throw new IllegalArgumentException(CHANGED_MESSAGE);
            checkAgainst(record, correction.getClockIn(), correction.getClockOut());
            LocalDate day = correction.getWorkDate();
            LocalDateTime clockOut = correction.getClockOut() != null ? correction.getClockOut() : record == null ? null : record.getClockOut();
            // 그날 승인된 반차가 있으면 지각·조퇴 기준을 옮긴다 (출퇴근과 같은 판정)
            List<com.company.cms.domain.leave.entity.LeaveType> halfDays = leaveRepository.findApprovedHalfDayTypes(correction.getUser().getId(), day);
            com.company.cms.domain.leave.entity.LeaveType halfDay = halfDays.isEmpty() ? null : halfDays.get(0);
            boolean late = AttendanceRules.isLate(day, correction.getClockIn().toLocalTime(), halfDay);
            boolean earlyLeave = clockOut != null && AttendanceRules.isEarlyLeave(day, clockOut, halfDay);
            if (record == null) {
                record = new AttendanceRecord(correction.getUser(), day, correction.getClockIn(), late);
                if (clockOut != null) record.clockOut(clockOut, earlyLeave);
                recordRepository.save(record);
            } else {
                record.correct(correction.getClockIn(), clockOut, late, earlyLeave);
            }
        }
        if (correction.getOvertimeEnd() != null) record.correctOvertimeEnd(correction.getOvertimeEnd());
        LocalDateTime now = LocalDateTime.now(clock);
        User decider = userRepository.getReferenceById(me.userId());
        correction.approve(decider, clean(note), now, before);
        notificationService.notify(correction.getUser().getId(), NotificationType.CORRECTION_APPROVED, "근태 정정 승인",
                summary(correction), PAGE_LINK);
        eventPublisher.publishEvent(decidedEvent(correction, decider, true, null));
        eventPublisher.publishEvent(IntranetStreamEvent.attendance(List.of(correction.getUser().getId())));
        publishToWatchers(correction.getUser().getId());
        return CorrectionDtos.Response.of(correction, record, true);
    }

    // 정정할 수 있는 가장 이른 날: 지난달 1일
    public static LocalDate oldestCorrectable(LocalDate today) {
        return today.withDayOfMonth(1).minusMonths(1);
    }

    private static CorrectionDecidedEvent decidedEvent(AttendanceCorrection c, User decider, boolean approved, String note) {
        return new CorrectionDecidedEvent(c.getUser().getId(), c.getWorkDate(), c.getClockIn(), c.getClockOut(), c.getOvertimeEnd(),
                approved, decider.getFullName(), note);
    }

    @Transactional
    public CorrectionDtos.Response reject(AuthenticatedUser me, Long id, String note) {
        String reason = clean(note);
        if (reason == null) throw new IllegalArgumentException("반려 사유를 입력해 주세요.");
        if (reason.length() > AttendanceCorrection.MAX_NOTE) {
            throw new IllegalArgumentException("반려 사유는 " + AttendanceCorrection.MAX_NOTE + "자 이하로 입력해 주세요.");
        }
        AttendanceCorrection correction = loadForDecision(me, id);
        User decider = userRepository.getReferenceById(me.userId());
        correction.reject(decider, reason, LocalDateTime.now(clock));
        notificationService.notify(correction.getUser().getId(), NotificationType.CORRECTION_REJECTED, "근태 정정 반려",
                summary(correction) + "\n사유: " + reason, PAGE_LINK);
        eventPublisher.publishEvent(decidedEvent(correction, decider, false, reason));
        publishToWatchers(correction.getUser().getId());
        return CorrectionDtos.Response.of(correction, null, true);
    }

    private AttendanceCorrection loadForDecision(AuthenticatedUser me, Long id) {
        AttendanceCorrection correction = correctionRepository.findDetailForUpdate(id)
                .orElseThrow(() -> new EntityNotFoundException("정정 요청을 찾을 수 없습니다."));
        if (correction.getUser().getId().equals(me.userId())) {
            throw new AccessDeniedException("본인이 요청한 정정은 직접 처리할 수 없습니다.");
        }
        if (!me.isAdmin()) {
            String mine = me.isManager() ? departmentLookup.departmentOf(me.userId()) : null;
            if (mine == null || !mine.equals(correction.getUser().getDepartment())) {
                throw new AccessDeniedException("같은 부서 팀장이나 관리자만 처리할 수 있습니다.");
            }
        }
        if (!correction.isPending()) throw new IllegalArgumentException("이미 처리된 요청입니다.");
        return correction;
    }

    // 초과 근무 종료는 끝난 초과 근무가 있는 날만, 시작보다 늦게 고칠 수 있다 (진행 중이면 종료 버튼으로 끝낸다)
    private static void checkOvertimeEnd(AttendanceRecord current, LocalDateTime overtimeEnd) {
        if (current == null || current.getOvertimeStart() == null) {
            throw new IllegalArgumentException("초과 근무 기록이 있는 날만 초과 근무 종료 시각을 정정할 수 있습니다.");
        }
        if (current.isOvertimeRunning()) throw new IllegalArgumentException("진행 중인 초과 근무는 종료 버튼으로 끝내 주세요.");
        if (!overtimeEnd.isAfter(current.getOvertimeStart())) {
            throw new IllegalArgumentException("초과 근무 종료 시각은 시작 시각보다 늦어야 합니다.");
        }
    }

    // 출퇴근 정정: 초과 근무 시작보다 늦게 퇴근할 수는 없다
    private static void checkAgainst(AttendanceRecord current, LocalDateTime clockIn, LocalDateTime clockOut) {
        if (current == null) return;
        if (current.getOvertimeStart() != null) {
            LocalDateTime out = clockOut != null ? clockOut : current.getClockOut();
            if (out != null && out.isAfter(current.getOvertimeStart())) {
                throw new IllegalArgumentException("퇴근 시각은 초과 근무 시작 시각보다 늦을 수 없습니다.");
            }
        }
        if (clockOut == null && current.getClockOut() != null && !current.getClockOut().isAfter(clockIn)) {
            throw new IllegalArgumentException("출근 시각은 퇴근 시각보다 빨라야 합니다.");
        }
    }

    // "2026-09-14 · 출근 09:00 · 퇴근 18:00 · 초과 근무 종료 21:30"
    private static String summary(AttendanceCorrection c) {
        StringBuilder text = new StringBuilder(c.getWorkDate().toString());
        if (c.getClockIn() != null) text.append(" · 출근 ").append(c.getClockIn().toLocalTime());
        if (c.getClockOut() != null) text.append(" · 퇴근 ").append(c.getClockOut().toLocalTime());
        if (c.getOvertimeEnd() != null) text.append(" · 초과 근무 종료 ").append(c.getOvertimeEnd().toLocalTime());
        return text.toString();
    }

    // 요청한 사람과 결정할 수 있는 사람(같은 부서 팀장, 관리자 전원)의 알림 카드를 다시 읽게 한다
    private void publishToWatchers(Long requesterId) {
        Set<Long> recipients = new HashSet<>(userRoleRepository.findLeaveWatcherIds(departmentLookup.departmentOf(requesterId)));
        recipients.add(requesterId);
        eventPublisher.publishEvent(IntranetStreamEvent.notifications(recipients, true));
    }

    private static String clean(String text) {
        if (text == null) return null;
        String trimmed = text.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
