package com.company.cms.domain.leave.entity;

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

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

// 휴가 신청 한 건. 팀장(1차) → 관리자(2차) 승인이 모두 나야 APPROVED 가 된다.
@Entity
@Table(name = "leave_requests")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class LeaveRequest extends BaseTimeEntity {

    public static final int MAX_REASON = 500;
    public static final int MAX_NOTE = 200;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "leave_id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", length = 20, nullable = false)
    private LeaveType type;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date", nullable = false)
    private LocalDate endDate;

    // 평일 기준 일수 (반차 0.5)
    @Column(name = "days", nullable = false, precision = 4, scale = 1)
    private BigDecimal days;

    @Column(name = "reason", length = MAX_REASON)
    private String reason;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private LeaveStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "step", length = 20, nullable = false)
    private LeaveStep step;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "team_lead_id")
    private User teamLead;

    @Column(name = "team_lead_decided_at")
    private LocalDateTime teamLeadDecidedAt;

    @Column(name = "team_lead_note", length = MAX_NOTE)
    private String teamLeadNote;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "admin_id")
    private User admin;

    @Column(name = "admin_decided_at")
    private LocalDateTime adminDecidedAt;

    @Column(name = "admin_note", length = MAX_NOTE)
    private String adminNote;

    public LeaveRequest(User user, LeaveType type, LocalDate startDate, LocalDate endDate, BigDecimal days, String reason, LeaveStep firstStep) {
        this.user = user;
        this.type = type;
        this.startDate = startDate;
        this.endDate = endDate;
        this.days = days;
        this.reason = reason;
        this.status = LeaveStatus.PENDING;
        this.step = firstStep;
    }

    public boolean isPending() {
        return status == LeaveStatus.PENDING;
    }

    // 팀장 1차 승인 → 관리자 차례로 넘어간다
    public void approveByTeamLead(User teamLead, String note, LocalDateTime at) {
        this.teamLead = teamLead;
        this.teamLeadDecidedAt = at;
        this.teamLeadNote = note;
        this.step = LeaveStep.ADMIN;
    }

    // 관리자 2차(최종) 승인
    public void approveByAdmin(User admin, String note, LocalDateTime at) {
        this.admin = admin;
        this.adminDecidedAt = at;
        this.adminNote = note;
        this.status = LeaveStatus.APPROVED;
        this.step = LeaveStep.DONE;
    }

    // 어느 단계에서든 반려하면 끝난다. 누가 반려했는지는 그 단계 칸에 남긴다
    public void reject(User decider, String note, LocalDateTime at) {
        if (step == LeaveStep.TEAM_LEAD) {
            this.teamLead = decider;
            this.teamLeadDecidedAt = at;
            this.teamLeadNote = note;
        } else {
            this.admin = decider;
            this.adminDecidedAt = at;
            this.adminNote = note;
        }
        this.status = LeaveStatus.REJECTED;
        this.step = LeaveStep.DONE;
    }

    // 최종 승인 때 그 시점의 공휴일 표로 일수를 다시 계산한다 (신청 뒤 임시공휴일이 생겼을 수 있다)
    public void recalculateDays(BigDecimal days) {
        this.days = days;
    }

    // 결정할 팀장이 없는 신청(부서가 없거나 팀장이 없는 부서)을 관리자 단계로 넘긴다
    public void escalateToAdmin() {
        if (step == LeaveStep.TEAM_LEAD) this.step = LeaveStep.ADMIN;
    }

    public void cancel() {
        this.status = LeaveStatus.CANCELED;
        this.step = LeaveStep.DONE;
    }
}
