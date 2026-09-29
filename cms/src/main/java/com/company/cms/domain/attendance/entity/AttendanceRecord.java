package com.company.cms.domain.attendance.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import com.company.cms.domain.attendance.AttendanceRules;
import com.company.cms.domain.user.entity.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;

// 한 사람의 하루 출퇴근 기록. 출근 버튼을 누를 때 만들어지고, 퇴근 버튼으로 clockOut 이 채워진다.
@Entity
@Table(name = "attendance_records")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AttendanceRecord extends BaseTimeEntity {

    // 근무일 18:00 뒤에 출근 없이 바로 초과 근무를 시작한 날의 표시 (note 에 남긴다)
    public static final String OVERTIME_ONLY_NOTE = "초과 근무만";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "record_id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "work_date", nullable = false)
    private LocalDate workDate;

    @Column(name = "clock_in", nullable = false)
    private LocalDateTime clockIn;

    @Column(name = "clock_out")
    private LocalDateTime clockOut;

    // 초과 근무는 본인이 버튼으로 시작하고 끝낸다 (18:00 자동 퇴근 뒤 더 일할 때)
    @Column(name = "overtime_start")
    private LocalDateTime overtimeStart;

    @Column(name = "overtime_end")
    private LocalDateTime overtimeEnd;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private AttendanceStatus status;

    @Column(name = "note", length = 200)
    private String note;

    public AttendanceRecord(User user, LocalDate workDate, LocalDateTime clockIn, boolean late) {
        this.user = user;
        this.workDate = workDate;
        this.clockIn = clockIn;
        this.status = AttendanceStatus.of(late, false);
    }

    // 근무 종료 뒤 출근 없이 초과 근무만 한 날. 출근 칸은 비울 수 없어 출근=퇴근=시작 시각(정규 근무 0분)으로 두고,
    // 판정(지각·조퇴)도 하지 않는다. 화면은 출근·퇴근 시각 대신 초과 근무만 보여 준다
    public static AttendanceRecord overtimeOnly(User user, LocalDate workDate, LocalDateTime at) {
        AttendanceRecord record = new AttendanceRecord(user, workDate, at, false);
        record.clockOut = at;
        record.overtimeStart = at;
        record.note = OVERTIME_ONLY_NOTE;
        return record;
    }

    public boolean isOvertimeOnly() {
        return OVERTIME_ONLY_NOTE.equals(note);
    }

    public boolean isClockedOut() {
        return clockOut != null;
    }

    public void clockOut(LocalDateTime at, boolean earlyLeave) {
        this.clockOut = at;
        this.status = AttendanceStatus.of(status.isLate(), earlyLeave);
    }

    // 출근부터 퇴근까지의 분에서 점심시간(12:00~13:00)을 뺀 값. 아직 퇴근 전이면 null
    public Long workedMinutes() {
        if (clockOut == null) return null;
        long total = Duration.between(clockIn, clockOut).toMinutes();
        return Math.max(0, total - AttendanceRules.lunchBreakMinutes(workDate, clockIn, clockOut));
    }

    // 초과 근무 분. 버튼으로 시작해 끝낸 구간만 센다 (진행 중이면 아직 0)
    public long overtimeMinutes() {
        if (overtimeStart == null || overtimeEnd == null) return 0;
        return Math.max(0, Duration.between(overtimeStart, overtimeEnd).toMinutes());
    }

    public boolean isOvertimeRunning() {
        return overtimeStart != null && overtimeEnd == null;
    }

    public void startOvertime(LocalDateTime at) {
        if (clockOut == null) {
            throw new IllegalArgumentException("퇴근 뒤에 초과 근무를 시작할 수 있습니다.");
        }
        if (overtimeStart != null) {
            throw new IllegalArgumentException("오늘 초과 근무는 이미 기록했습니다.");
        }
        this.overtimeStart = at;
    }

    public void endOvertime(LocalDateTime at) {
        if (!isOvertimeRunning()) {
            throw new IllegalArgumentException("시작한 초과 근무가 없습니다.");
        }
        this.overtimeEnd = at;
    }

    // 근태 정정 승인: 끝난 초과 근무의 종료 시각을 고친다 (자정 자동 종료를 실제 끝난 시각으로)
    public void correctOvertimeEnd(LocalDateTime at) {
        this.overtimeEnd = at;
    }

    // 근태 정정 승인: 출근·퇴근 시각과 판정을 고친다 (초과 근무 구간은 그대로)
    public void correct(LocalDateTime clockIn, LocalDateTime clockOut, boolean late, boolean earlyLeave) {
        this.clockIn = clockIn;
        this.clockOut = clockOut;
        this.status = AttendanceStatus.of(late, earlyLeave);
    }

}
