package com.company.cms.domain.attendance.service;

import com.company.cms.domain.attendance.AttendanceRules;
import com.company.cms.domain.attendance.dto.AttendanceRecordResponse;
import com.company.cms.domain.attendance.dto.AttendanceSummary;
import com.company.cms.domain.attendance.dto.MonthlyAttendanceResponse;
import com.company.cms.domain.attendance.dto.TodayAttendanceResponse;
import com.company.cms.domain.attendance.entity.AttendanceRecord;
import com.company.cms.domain.attendance.repository.AttendanceRecordRepository;
import com.company.cms.domain.leave.dto.ApprovedLeave;
import com.company.cms.domain.leave.repository.LeaveRequestRepository;
import com.company.cms.domain.attendance.dto.OpenOvertimeRow;
import com.company.cms.domain.notification.entity.NotificationType;
import com.company.cms.domain.notification.service.NotificationService;
import com.company.cms.domain.stream.event.IntranetStreamEvent;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.company.cms.domain.user.service.UserJoinDateLookup;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

// 출퇴근 기록. 시각은 주입된 Clock(한국 시간) 기준이라 클라이언트 시계와 무관하다.
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AttendanceService {

    private static final Logger log = LoggerFactory.getLogger(AttendanceService.class);
    public static final String AUTO_CLOCK_OUT_NOTE = "18:00 자동 퇴근";
    // 자정 자동 종료 알림을 누르면 이 뒤에 날짜를 붙인 주소로 가서 그 날의 정정 요청 양식이 열린다
    public static final String OVERTIME_CORRECTION_LINK = "/intranet/attendance?correct=";
    public static final String AFTER_WORK_END_MESSAGE = "오늘 근무 시간(18:00)이 끝나 출근할 수 없습니다. 더 일하려면 초과 근무를 눌러 주세요.";
    public static final String BEFORE_WORK_END_OVERTIME_MESSAGE = "초과 근무는 근무 종료(18:00) 이후에 시작할 수 있습니다.";
    public static final String LUNCH_TIME_MESSAGE = "점심시간(12:00~13:00)에는 출근할 수 없습니다. 13:00 이후에 눌러 주세요.";

    private final AttendanceRecordRepository recordRepository;
    private final LeaveRequestRepository leaveRepository;
    private final UserRepository userRepository;
    private final Clock clock;
    // 기록이 바뀌면 본인 화면에 실시간 신호를 보낸다 (커밋 뒤에 IntranetStreamPublisher 가 전송)
    private final ApplicationEventPublisher eventPublisher;
    private final UserJoinDateLookup joinDateLookup;
    private final NotificationService notificationService;
    private final com.company.cms.domain.attendance.repository.AttendanceCorrectionRepository correctionRepository;

    public TodayAttendanceResponse today(Long userId) {
        return today(userId, LocalDateTime.now(clock));
    }

    // 시각을 받는 버전 (테스트용)
    public TodayAttendanceResponse today(Long userId, LocalDateTime now) {
        // 자정을 넘겨 일하는 중이면 어제 기록이 아직 열려 있다. 그 기록을 그대로 보여줘야 퇴근을 찍을 수 있다.
        // 어제 초과 근무가 아직 안 끝났으면(자정 자동 종료가 건너뛰어진 경우) 그 기록도 보여줘야 "초과 근무 종료"를 누를 수 있다
        AttendanceRecord record = recordRepository.findByUserIdAndWorkDate(userId, now.toLocalDate())
                .or(() -> recordRepository.findByUserIdAndWorkDate(userId, now.toLocalDate().minusDays(1))
                        .filter(r -> !r.isClockedOut() || r.isOvertimeRunning()))
                .orElse(null);
        return new TodayAttendanceResponse(
                now.toLocalDate(), now, AttendanceRules.isWorkday(now.toLocalDate()),
                record == null ? null : AttendanceRecordResponse.from(record),
                AttendanceRules.WORK_START.toString(), AttendanceRules.WORK_END.toString(),
                AttendanceRules.LUNCH_START.toString(), AttendanceRules.LUNCH_END.toString(),
                AttendanceRules.LATE_ALLOWANCE_MINUTES);
    }

    // 출근: 하루 한 번. 09:00 을 넘겼으면 지각 (주말은 판정 없음)
    @Transactional
    public AttendanceRecordResponse clockIn(Long userId) {
        return clockIn(userId, LocalDateTime.now(clock));
    }

    // 시각을 받는 버전. 버튼은 위의 서버 시각으로 부르고, 테스트는 정해진 시각으로 부른다
    @Transactional
    public AttendanceRecordResponse clockIn(Long userId, LocalDateTime now) {
        LocalDate today = now.toLocalDate();
        if (recordRepository.findByUserIdAndWorkDate(userId, today).isPresent()) {
            throw new IllegalArgumentException("오늘은 이미 출근했습니다.");
        }
        // 어제 기록은 한 번만 읽어 두 가지를 본다: 퇴근이 안 찍혔으면 막고,
        // 초과 근무가 아직 열려 있으면(자정 자동 종료가 건너뛰어진 경우) 어제 24:00 으로 끝내 두고 출근한다
        AttendanceRecord yesterday = recordRepository.findByUserIdAndWorkDate(userId, today.minusDays(1)).orElse(null);
        // 어제 근무 종료 전에 출근했는데 퇴근이 비어 있으면 18:00 자동 퇴근을 놓친 것(서버가 그때 꺼져 있었음)이라 그날 18:00 으로 마감하고 출근한다
        if (yesterday != null && missedAutoClose(yesterday)) {
            yesterday.closeAtWorkEnd(AttendanceRules.workEndOf(yesterday.getWorkDate()), AUTO_CLOCK_OUT_NOTE);
        }
        if (yesterday != null && !yesterday.isClockedOut()) {
            throw new IllegalArgumentException("어제 퇴근 기록이 없습니다. 먼저 퇴근을 눌러 마감해 주세요.");
        }
        if (yesterday != null && yesterday.isOvertimeRunning()) {
            yesterday.endOvertime(overtimeCutoff(yesterday.getWorkDate()));
        }
        // 근무일 18:00 뒤의 출근은 받지 않는다. 자동 퇴근 대상도 아니라 "근무 중"으로 남기 때문이다
        if (AttendanceRules.isAfterWorkEnd(today, now.toLocalTime())) {
            throw new IllegalArgumentException(AFTER_WORK_END_MESSAGE);
        }
        // 근무일 점심시간에는 출근을 받지 않는다. 화면이 버튼을 막지만, 다른 탭·직접 호출도 같은 규칙을 따르게 한다
        if (AttendanceRules.isLunchTime(today, now.toLocalTime())) {
            throw new IllegalArgumentException(LUNCH_TIME_MESSAGE);
        }
        // 기록에는 사용자 참조(FK)만 필요하다. 행을 읽지 않고 참조만 건다 (로그인한 사용자라 존재한다)
        AttendanceRecord record = recordRepository.save(
                new AttendanceRecord(userRepository.getReferenceById(userId), today, now, AttendanceRules.isLate(today, now.toLocalTime(), approvedHalfDay(userId, today))));
        changed(userId);
        return AttendanceRecordResponse.from(record);
    }

    // 퇴근: 오늘 출근 기록이 있고 아직 퇴근 전일 때만. 18:00 전이면 조퇴 (주말은 판정 없음)
    @Transactional
    public AttendanceRecordResponse clockOut(Long userId) {
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDate today = now.toLocalDate();
        AttendanceRecord todayRecord = recordRepository.findByUserIdAndWorkDate(userId, today).orElse(null);
        if (todayRecord != null && todayRecord.isClockedOut()) {
            throw new IllegalArgumentException("오늘은 이미 퇴근했습니다.");
        }
        // 오늘 출근 기록이 없으면, 자정을 넘겨 일하는 중일 수 있으니 어제의 열린 기록을 마감한다
        AttendanceRecord record = todayRecord != null
                ? todayRecord
                : openRecordOf(userId, today.minusDays(1))
                        .orElseThrow(() -> new IllegalArgumentException("먼저 출근을 눌러주세요."));
        // 어제 근무 종료 전에 출근한 기록이면 18:00 자동 퇴근을 놓친 것이다: 다음 날 누른 시각이 아니라 그날 18:00 으로 마감한다
        // (예전에는 다음 날 아침 시각으로 닫혀 근무 시간이 15시간 넘게 잡혔다)
        if (record != todayRecord && missedAutoClose(record)) {
            record.closeAtWorkEnd(AttendanceRules.workEndOf(record.getWorkDate()), AUTO_CLOCK_OUT_NOTE);
            changed(userId);
            return AttendanceRecordResponse.from(record);
        }
        // 조퇴 판정은 그 기록의 근무일 기준이다 (다음 날 새벽 퇴근은 조퇴가 아니다)
        record.clockOut(now, AttendanceRules.isEarlyLeave(record.getWorkDate(), now, approvedHalfDay(userId, record.getWorkDate())));
        changed(userId);
        return AttendanceRecordResponse.from(record);
    }

    // 그날 승인된 반차 종류 (없으면 null). 지각·조퇴 기준을 옮긴다
    private com.company.cms.domain.leave.entity.LeaveType approvedHalfDay(Long userId, LocalDate date) {
        List<com.company.cms.domain.leave.entity.LeaveType> types = leaveRepository.findApprovedHalfDayTypes(userId, date);
        return types.isEmpty() ? null : types.get(0);
    }

    // 초과 근무 시작: 퇴근이 찍힌 뒤에 누른다 (18:00 자동 퇴근 뒤 더 일하는 경우).
    // 근무일 18:00 뒤에 출근 기록이 없으면 출근 없이 초과 근무만 하는 기록을 새로 만든다
    @Transactional
    public AttendanceRecordResponse startOvertime(Long userId) {
        return startOvertime(userId, LocalDateTime.now(clock));
    }

    @Transactional
    public AttendanceRecordResponse startOvertime(Long userId, LocalDateTime now) {
        LocalDate today = now.toLocalDate();
        // 근무일에는 18:00 부터 시작할 수 있다 (일찍 퇴근한 뒤 바로 누르는 것을 막는다). 주말·공휴일은 제한 없음
        if (AttendanceRules.isWorkday(today) && !AttendanceRules.isAfterWorkEnd(today, now.toLocalTime())) {
            throw new IllegalArgumentException(BEFORE_WORK_END_OVERTIME_MESSAGE);
        }
        Optional<AttendanceRecord> existing = recordRepository.findByUserIdAndWorkDate(userId, today);
        if (existing.isPresent()) {
            existing.get().startOvertime(now);
            changed(userId);
            return AttendanceRecordResponse.from(existing.get());
        }
        // 주말·공휴일에 출근 없이 누른 경우 (근무일은 위에서 18:00 뒤만 여기로 온다)
        if (!AttendanceRules.isAfterWorkEnd(today, now.toLocalTime())) {
            throw new IllegalArgumentException("오늘 출근 기록이 없습니다.");
        }
        if (openRecordOf(userId, today.minusDays(1)).isPresent()) {
            throw new IllegalArgumentException("어제 퇴근 기록이 없습니다. 먼저 퇴근을 눌러 마감해 주세요.");
        }
        AttendanceRecord record = recordRepository.save(AttendanceRecord.overtimeOnly(userRepository.getReferenceById(userId), today, now));
        changed(userId);
        return AttendanceRecordResponse.from(record);
    }

    // 초과 근무 종료. 자정을 넘겨 눌러도 어제 시작한 구간을 닫되, 끝난 시각은 그 근무일의 24:00 을 넘지 않는다
    @Transactional
    public AttendanceRecordResponse endOvertime(Long userId) {
        return endOvertime(userId, LocalDateTime.now(clock));
    }

    @Transactional
    public AttendanceRecordResponse endOvertime(Long userId, LocalDateTime now) {
        AttendanceRecord record = recordRepository.findByUserIdAndWorkDate(userId, now.toLocalDate())
                .filter(AttendanceRecord::isOvertimeRunning)
                .or(() -> recordRepository.findByUserIdAndWorkDate(userId, now.toLocalDate().minusDays(1))
                        .filter(AttendanceRecord::isOvertimeRunning))
                .orElseThrow(() -> new IllegalArgumentException("시작한 초과 근무가 없습니다."));
        LocalDateTime cutoff = overtimeCutoff(record.getWorkDate());
        record.endOvertime(now.isAfter(cutoff) ? cutoff : now);
        changed(userId);
        return AttendanceRecordResponse.from(record);
    }

    // 매일 근무 종료 시각(18:00)에 아직 퇴근하지 않은 기록을 자동으로 마감한다.
    // 더 일할 사람은 "초과 근무" 버튼을 눌러 따로 기록한다.
    // - 18:00 전에 출근한 기록: 그날 18:00 으로 마감. 18:00 에 서버가 꺼져 있었던 날(배포·재부팅)도 날짜 제한 없이 되짚는다
    //   (예전에는 최근 7일만 되짚어, 그보다 오래 빠진 기록이 "근무 중"으로 영영 남았다)
    // - 18시 뒤(주말·공휴일 저녁, 또는 그 규칙 전)에 출근한 기록: 자정을 넘겨 일할 수 있으니 다음 날까지는 두고(그날 퇴근을 누르면
    //   어제 기록으로 마감된다), 그 뒤에도 열려 있으면 그 근무일 24:00 으로 마감하고 정정 요청 알림을 남긴다
    //   (예전에는 자동 퇴근 대상이 아니어서 퇴근을 안 누르면 영영 "근무 중"이었다)
    // (서버가 켜질 때도 한 번 부른다, BatchJobs). 쿼리: 열린 날짜 조회 1번 + 날짜마다 대상 조회·벌크 UPDATE (보통 오늘 하루)
    @Transactional
    public int autoClockOut() {
        return autoClockOut(LocalDateTime.now(clock));
    }

    // 시각을 받는 버전 (테스트용)
    @Transactional
    public int autoClockOut(LocalDateTime now) {
        LocalDate today = now.toLocalDate();
        Set<Long> closedUsers = new HashSet<>();
        int closed = 0;
        for (LocalDate day : recordRepository.findOpenWorkDatesUpTo(today)) {
            LocalDateTime at = AttendanceRules.workEndOf(day);
            // 오늘은 18:00 이 지난 뒤에만
            if (at.isAfter(now)) continue;
            List<Long> users = recordRepository.findUserIdsToAutoClose(day, at);
            if (!users.isEmpty()) {
                closed += recordRepository.autoClose(day, at, AUTO_CLOCK_OUT_NOTE, now);
                closedUsers.addAll(users);
                if (!day.equals(today)) log.warn("{} 18:00 자동 퇴근이 빠져 있어 {}건을 그날 18:00 으로 마감했습니다.", day, users.size());
            }
            // 근무 종료 뒤에 출근한 기록: 다음 날까지 지나도 열려 있으면 그 근무일 24:00 으로 마감
            if (!day.isBefore(today.minusDays(1))) continue;
            List<Long> lateUsers = recordRepository.findUserIdsOpenAfterWorkEnd(day, at);
            if (lateUsers.isEmpty()) continue;
            closed += recordRepository.closeOpenAfterWorkEnd(day, at, overtimeCutoff(day), MIDNIGHT_CLOCK_OUT_NOTE, now);
            closedUsers.addAll(lateUsers);
            log.warn("{} 근무 종료 뒤 출근한 기록 {}건이 다음 날까지 퇴근하지 않아 그날 24:00 으로 마감했습니다.", day, lateUsers.size());
            for (Long userId : lateUsers) {
                notificationService.notify(userId, NotificationType.CLOCK_OUT_AUTO_CLOSED, "자동 퇴근 처리",
                        day + " 근무가 퇴근 기록 없이 남아 있어 그날 24:00 으로 퇴근 처리했습니다.\n실제 퇴근 시각이 다르면 눌러서 정정을 요청해 주세요.",
                        OVERTIME_CORRECTION_LINK + day);
            }
        }
        if (closedUsers.isEmpty()) return 0;
        // 페이지를 켜 둔 사람의 카드가 곧바로 "퇴근 완료"로 바뀌도록
        eventPublisher.publishEvent(IntranetStreamEvent.attendance(closedUsers));
        log.info("근무 종료로 퇴근하지 않은 기록 {}건을 자동 마감했습니다.", closed);
        return closed;
    }

    // 근무 종료 뒤에 출근해 다음 날까지 퇴근하지 않은 기록을 24:00 으로 마감할 때 남기는 메모
    public static final String MIDNIGHT_CLOCK_OUT_NOTE = "퇴근 기록이 없어 24:00 자동 퇴근";

    // 지난 날짜의 기록인데 그날 근무 종료(18:00) 전에 출근했고 퇴근이 비어 있다: 자동 퇴근을 놓친 기록
    private boolean missedAutoClose(AttendanceRecord record) {
        LocalDateTime workEnd = AttendanceRules.workEndOf(record.getWorkDate());
        return !record.isClockedOut() && !record.getClockIn().isAfter(workEnd) && LocalDateTime.now(clock).isAfter(workEnd);
    }

    // 매일 자정에 아직 끝내지 않은 초과 근무를 그 근무일의 24:00 으로 끝낸다. 초과 근무가 날짜를 넘기지 않으니
    // 다음 날 종료 버튼이 사라지거나, 끝나지 않은 채 남거나, 다음 날 출근과 겹치는 일이 없다.
    // 쿼리: 대상(사람·날짜) 조회 1번 + 날짜별 벌크 UPDATE(보통 1번) + 알림 INSERT(끝낸 건수만큼). 작업이 며칠 건너뛰어져도(OVERTIME_CATCH_UP_DAYS 안) 다음 자정에 함께 끝낸다
    @Transactional
    public int autoEndOvertime() {
        return autoEndOvertime(LocalDate.now(clock));
    }

    // 날짜를 받는 버전 (테스트용)
    @Transactional
    public int autoEndOvertime(LocalDate today) {
        LocalDate from = today.minusDays(OVERTIME_CATCH_UP_DAYS);
        List<OpenOvertimeRow> open = recordRepository.findOpenOvertimeBetween(from, today);
        if (open.isEmpty()) return 0;
        Set<Long> users = open.stream().map(OpenOvertimeRow::userId).collect(java.util.stream.Collectors.toSet());
        // 대상이 있는 날짜마다 한 번씩 (최대 OVERTIME_CATCH_UP_DAYS 번, 보통 하루)
        LocalDateTime now = LocalDateTime.now(clock);
        int ended = 0;
        for (LocalDate day : open.stream().map(OpenOvertimeRow::workDate).distinct().toList()) {
            ended += recordRepository.autoEndOvertimeOn(day, overtimeCutoff(day), now);
        }
        // 끝낸 사람마다 알림을 남긴다. 누르면 근태 화면에서 그 날짜의 정정 요청 양식이 열린다 (실제 끝난 시각으로 고치도록)
        for (OpenOvertimeRow row : open) {
            notificationService.notify(row.userId(), NotificationType.OVERTIME_AUTO_ENDED, "초과 근무 자동 종료",
                    row.workDate() + " 초과 근무가 24:00에 자동 종료됐습니다.\n실제 종료 시각이 다르면 눌러서 정정을 요청해 주세요.",
                    OVERTIME_CORRECTION_LINK + row.workDate());
        }
        // 페이지를 켜 둔 사람의 카드가 곧바로 "초과 근무 끝"으로 바뀌고, 알림 카드도 다시 읽도록
        eventPublisher.publishEvent(IntranetStreamEvent.attendance(users));
        eventPublisher.publishEvent(IntranetStreamEvent.notifications(users, false));
        log.info("{} 전의 끝내지 않은 초과 근무 {}건을 그 날 24:00 으로 자동 종료했습니다.", today, ended);
        return ended;
    }

    // 자정 작업이 돌지 못한 날(배포·서버 중단)이 있어도 되짚어 끝내는 기간
    static final int OVERTIME_CATCH_UP_DAYS = 7;

    // 초과 근무가 끝나는 가장 늦은 시각: 그 근무일의 24:00 (다음 날 00:00)
    static LocalDateTime overtimeCutoff(LocalDate workDate) {
        return workDate.plusDays(1).atStartOfDay();
    }

    private void changed(Long userId) {
        eventPublisher.publishEvent(IntranetStreamEvent.attendance(List.of(userId)));
    }

    // 그 날짜의 기록이 아직 퇴근 전이면 돌려준다
    private Optional<AttendanceRecord> openRecordOf(Long userId, LocalDate date) {
        return recordRepository.findByUserIdAndWorkDate(userId, date).filter(r -> !r.isClockedOut());
    }

    public MonthlyAttendanceResponse month(Long userId, YearMonth month) {
        List<AttendanceRecord> records = recordRepository.findAllByUserIdAndWorkDateBetweenOrderByWorkDateAsc(
                userId, month.atDay(1), month.atEndOfMonth());
        List<ApprovedLeave> leaves = leaveRepository.findApprovedBetween(userId, month.atDay(1), month.atEndOfMonth()).stream()
                .map(ApprovedLeave::from).toList();
        // 입사일(계정 생성일)은 바뀌지 않아 캐시에서 (월 근태를 열 때마다 사용자 행을 읽지 않는다)
        LocalDate joinedOn = joinDateLookup.joinedOn(userId);
        // 결근에서 빼는 날: 기록이 있는 날과 승인된 휴가 날. 반차는 나머지 반나절을 일해야 하므로 빼지 않는다
        Set<LocalDate> excused = new HashSet<>();
        records.forEach(r -> excused.add(r.getWorkDate()));
        for (ApprovedLeave leave : leaves) {
            if (leave.type().isHalfDay()) continue;
            for (LocalDate d = leave.startDate(); !d.isAfter(leave.endDate()); d = d.plusDays(1)) excused.add(d);
        }
        int absent = AttendanceRules.countAbsentDays(month, joinedOn, LocalDate.now(clock), excused);
        return new MonthlyAttendanceResponse(
                month.toString(),
                records.stream().map(AttendanceRecordResponse::from).toList(),
                AttendanceSummary.of(records).withAbsentDays(absent),
                leaves,
                joinedOn,
                correctionRepository.findPendingDates(userId, month.atDay(1), month.atEndOfMonth()));
    }
}
