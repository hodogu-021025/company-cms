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
import com.company.cms.domain.stream.event.IntranetStreamEvent;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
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
    public static final String AFTER_WORK_END_MESSAGE = "오늘 근무 시간(18:00)이 끝나 출근할 수 없습니다. 더 일하려면 초과 근무를 눌러 주세요.";
    public static final String BEFORE_WORK_END_OVERTIME_MESSAGE = "초과 근무는 근무 종료(18:00) 이후에 시작할 수 있습니다.";
    public static final String LUNCH_TIME_MESSAGE = "점심시간(12:00~13:00)에는 출근할 수 없습니다. 13:00 이후에 눌러 주세요.";

    private final AttendanceRecordRepository recordRepository;
    private final LeaveRequestRepository leaveRepository;
    private final UserRepository userRepository;
    private final Clock clock;
    // 기록이 바뀌면 본인 화면에 실시간 신호를 보낸다 (커밋 뒤에 IntranetStreamPublisher 가 전송)
    private final ApplicationEventPublisher eventPublisher;

    public TodayAttendanceResponse today(Long userId) {
        LocalDateTime now = LocalDateTime.now(clock);
        // 자정을 넘겨 일하는 중이면 어제 기록이 아직 열려 있다. 그 기록을 그대로 보여줘야 퇴근을 찍을 수 있다
        AttendanceRecord record = recordRepository.findByUserIdAndWorkDate(userId, now.toLocalDate())
                .or(() -> openRecordOf(userId, now.toLocalDate().minusDays(1)))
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
        if (openRecordOf(userId, today.minusDays(1)).isPresent()) {
            throw new IllegalArgumentException("어제 퇴근 기록이 없습니다. 먼저 퇴근을 눌러 마감해 주세요.");
        }
        // 근무일 18:00 뒤의 출근은 받지 않는다. 자동 퇴근 대상도 아니라 "근무 중"으로 남기 때문이다
        if (AttendanceRules.isAfterWorkEnd(today, now.toLocalTime())) {
            throw new IllegalArgumentException(AFTER_WORK_END_MESSAGE);
        }
        // 근무일 점심시간에는 출근을 받지 않는다. 화면이 버튼을 막지만, 다른 탭·직접 호출도 같은 규칙을 따르게 한다
        if (AttendanceRules.isLunchTime(today, now.toLocalTime())) {
            throw new IllegalArgumentException(LUNCH_TIME_MESSAGE);
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        AttendanceRecord record = recordRepository.save(
                new AttendanceRecord(user, today, now, AttendanceRules.isLate(today, now.toLocalTime())));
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
        // 조퇴 판정은 그 기록의 근무일 기준이다 (다음 날 새벽 퇴근은 조퇴가 아니다)
        record.clockOut(now, AttendanceRules.isEarlyLeave(record.getWorkDate(), now));
        changed(userId);
        return AttendanceRecordResponse.from(record);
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
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        AttendanceRecord record = recordRepository.save(AttendanceRecord.overtimeOnly(user, today, now));
        changed(userId);
        return AttendanceRecordResponse.from(record);
    }

    // 초과 근무 종료. 자정을 넘겨 눌러도 어제 시작한 구간을 닫는다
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
        record.endOvertime(now);
        changed(userId);
        return AttendanceRecordResponse.from(record);
    }

    // 매일 근무 종료 시각(18:00)에 아직 퇴근하지 않은 기록을 자동으로 마감한다.
    // 더 일할 사람은 "초과 근무" 버튼을 눌러 따로 기록한다. 18시 뒤에 출근한 기록은 건드리지 않는다
    @Scheduled(cron = "${attendance.auto-clock-out-cron:0 0 18 * * *}", zone = "Asia/Seoul")
    @Transactional
    public int autoClockOut() {
        LocalDate today = LocalDate.now(clock);
        LocalDateTime at = AttendanceRules.workEndOf(today);
        Set<Long> closedUsers = new HashSet<>();
        for (AttendanceRecord record : recordRepository.findAllByWorkDateAndClockOutIsNull(today)) {
            if (record.getClockIn().isAfter(at)) continue;
            record.clockOut(at, false);
            record.markAutoClosed(AUTO_CLOCK_OUT_NOTE);
            closedUsers.add(record.getUser().getId());
        }
        int closed = closedUsers.size();
        if (closed > 0) {
            // 페이지를 켜 둔 사람의 카드가 곧바로 "퇴근 완료"로 바뀌도록
            eventPublisher.publishEvent(IntranetStreamEvent.attendance(closedUsers));
            log.info("{} 근무 종료로 퇴근하지 않은 기록 {}건을 자동 마감했습니다.", today, closed);
        }
        return closed;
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
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        LocalDate joinedOn = user.getCreatedAt().toLocalDate();
        // 결근에서 빼는 날: 기록이 있는 날과 승인된 휴가 날
        Set<LocalDate> excused = new HashSet<>();
        records.forEach(r -> excused.add(r.getWorkDate()));
        for (ApprovedLeave leave : leaves) {
            for (LocalDate d = leave.startDate(); !d.isAfter(leave.endDate()); d = d.plusDays(1)) excused.add(d);
        }
        int absent = AttendanceRules.countAbsentDays(month, joinedOn, LocalDate.now(clock), excused);
        return new MonthlyAttendanceResponse(
                month.toString(),
                records.stream().map(AttendanceRecordResponse::from).toList(),
                AttendanceSummary.of(records).withAbsentDays(absent),
                leaves,
                joinedOn);
    }
}
