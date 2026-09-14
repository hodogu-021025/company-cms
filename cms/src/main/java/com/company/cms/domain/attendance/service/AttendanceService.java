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
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;

// 출퇴근 기록. 시각은 주입된 Clock(한국 시간) 기준이라 클라이언트 시계와 무관하다.
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AttendanceService {

    private final AttendanceRecordRepository recordRepository;
    private final LeaveRequestRepository leaveRepository;
    private final UserRepository userRepository;
    private final Clock clock;

    public TodayAttendanceResponse today(Long userId) {
        LocalDateTime now = LocalDateTime.now(clock);
        AttendanceRecord record = recordRepository.findByUserIdAndWorkDate(userId, now.toLocalDate()).orElse(null);
        return new TodayAttendanceResponse(
                now.toLocalDate(), now, AttendanceRules.isWorkday(now.toLocalDate()),
                record == null ? null : AttendanceRecordResponse.from(record),
                AttendanceRules.WORK_START.toString(), AttendanceRules.WORK_END.toString(), AttendanceRules.LATE_ALLOWANCE_MINUTES);
    }

    // 출근: 하루 한 번. 09:00 을 넘겼으면 지각 (주말은 판정 없음)
    @Transactional
    public AttendanceRecordResponse clockIn(Long userId) {
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDate today = now.toLocalDate();
        if (recordRepository.findByUserIdAndWorkDate(userId, today).isPresent()) {
            throw new IllegalArgumentException("오늘은 이미 출근했습니다.");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        AttendanceRecord record = recordRepository.save(
                new AttendanceRecord(user, today, now, AttendanceRules.isLate(today, now.toLocalTime())));
        return AttendanceRecordResponse.from(record);
    }

    // 퇴근: 오늘 출근 기록이 있고 아직 퇴근 전일 때만. 18:00 전이면 조퇴 (주말은 판정 없음)
    @Transactional
    public AttendanceRecordResponse clockOut(Long userId) {
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDate today = now.toLocalDate();
        AttendanceRecord record = recordRepository.findByUserIdAndWorkDate(userId, today)
                .orElseThrow(() -> new IllegalArgumentException("먼저 출근을 눌러주세요."));
        if (record.isClockedOut()) {
            throw new IllegalArgumentException("오늘은 이미 퇴근했습니다.");
        }
        record.clockOut(now, AttendanceRules.isEarlyLeave(today, now.toLocalTime()));
        return AttendanceRecordResponse.from(record);
    }

    public MonthlyAttendanceResponse month(Long userId, YearMonth month) {
        List<AttendanceRecord> records = recordRepository.findAllByUserIdAndWorkDateBetweenOrderByWorkDateAsc(
                userId, month.atDay(1), month.atEndOfMonth());
        return new MonthlyAttendanceResponse(
                month.toString(),
                records.stream().map(AttendanceRecordResponse::from).toList(),
                AttendanceSummary.of(records),
                leaveRepository.findApprovedBetween(userId, month.atDay(1), month.atEndOfMonth()).stream().map(ApprovedLeave::from).toList());
    }
}
