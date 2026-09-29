package com.company.cms.domain.attendance.entity;

import com.company.cms.common.entity.BaseTimeEntity;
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

import java.time.LocalDate;
import java.time.LocalDateTime;

// 근태 정정 요청 한 건. 같은 부서 팀장이나 관리자가 승인하면 그 날 근태 기록에 반영된다
@Entity
@Table(name = "attendance_corrections")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AttendanceCorrection extends BaseTimeEntity {

    public static final int MAX_REASON = 300;
    public static final int MAX_NOTE = 200;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "correction_id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "work_date", nullable = false)
    private LocalDate workDate;

    // 초과 근무만 한 날의 요청이면 비어 있다 (초과 근무 종료만 고친다)
    @Column(name = "clock_in")
    private LocalDateTime clockIn;

    // 오늘 날짜의 요청이면 비워 둘 수 있다 (출근만 고칠 때)
    @Column(name = "clock_out")
    private LocalDateTime clockOut;

    // 고칠 초과 근무 종료 시각 (그 날 안). 고치지 않으면 비어 있다
    @Column(name = "overtime_end")
    private LocalDateTime overtimeEnd;

    @Column(name = "reason", length = MAX_REASON, nullable = false)
    private String reason;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private CorrectionStatus status;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "decider_id")
    private User decider;

    @Column(name = "decided_at")
    private LocalDateTime decidedAt;

    @Column(name = "decision_note", length = MAX_NOTE)
    private String decisionNote;

    // 승인할 때 덮어쓰기 전의 그 날 기록 (추적용). hadRecord 가 false 면 기록이 없던 날이라 새로 만들었다. 승인 전에는 비어 있다
    @Column(name = "had_record")
    private Boolean hadRecord;

    @Column(name = "before_clock_in")
    private LocalDateTime beforeClockIn;

    @Column(name = "before_clock_out")
    private LocalDateTime beforeClockOut;

    @Column(name = "before_overtime_end")
    private LocalDateTime beforeOvertimeEnd;

    public AttendanceCorrection(User user, LocalDate workDate, LocalDateTime clockIn, LocalDateTime clockOut, LocalDateTime overtimeEnd, String reason) {
        this.user = user;
        this.workDate = workDate;
        this.clockIn = clockIn;
        this.clockOut = clockOut;
        this.overtimeEnd = overtimeEnd;
        this.reason = reason;
        this.status = CorrectionStatus.PENDING;
    }

    public boolean isPending() {
        return status == CorrectionStatus.PENDING;
    }

    // before: 승인으로 고치기 직전의 그 날 기록 (없으면 null)
    public void approve(User decider, String note, LocalDateTime at, com.company.cms.domain.attendance.AttendanceDay before) {
        decide(CorrectionStatus.APPROVED, decider, note, at);
        this.hadRecord = before != null;
        if (before != null) {
            this.beforeClockIn = before.getClockIn();
            this.beforeClockOut = before.getClockOut();
            this.beforeOvertimeEnd = before.getOvertimeEnd();
        }
    }

    public void reject(User decider, String note, LocalDateTime at) {
        decide(CorrectionStatus.REJECTED, decider, note, at);
    }

    public void cancel() {
        if (!isPending()) throw new IllegalArgumentException("이미 처리된 요청은 취소할 수 없습니다.");
        this.status = CorrectionStatus.CANCELED;
    }

    private void decide(CorrectionStatus to, User decider, String note, LocalDateTime at) {
        if (!isPending()) throw new IllegalArgumentException("이미 처리된 요청입니다.");
        this.status = to;
        this.decider = decider;
        this.decisionNote = note;
        this.decidedAt = at;
    }
}
