package com.company.cms.domain.approval.entity;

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

import java.time.LocalDateTime;

// 결재선의 한 단계. 상신할 때는 역할(팀장·관리자)만 정해지고, 결재하면 그 사람·결정·의견이 남는다
@Entity
@Table(name = "approval_steps")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ApprovalStep {

    public static final int MAX_COMMENT = 500;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "step_id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "document_id", nullable = false)
    private ApprovalDocument document;

    @Column(name = "step_order", nullable = false)
    private int stepOrder;

    @Enumerated(EnumType.STRING)
    @Column(name = "role", length = 20, nullable = false)
    private ApprovalStepRole role;

    // TEAM_LEAD 단계: 결재할 팀장의 부서 (상신 때 기안자 부서)
    @Column(name = "department", length = 50)
    private String department;

    @Enumerated(EnumType.STRING)
    @Column(name = "decision", length = 20)
    private ApprovalDecision decision;

    @Column(name = "decider_id")
    private Long deciderId;

    @Column(name = "decider_name", length = 50)
    private String deciderName;

    @Column(name = "decided_at")
    private LocalDateTime decidedAt;

    @Column(name = "comment", length = MAX_COMMENT)
    private String comment;

    ApprovalStep(ApprovalDocument document, int stepOrder, ApprovalStepRole role, String department) {
        this.document = document;
        this.stepOrder = stepOrder;
        this.role = role;
        this.department = department;
    }

    void decide(ApprovalDecision decision, Long deciderId, String deciderName, String comment, LocalDateTime at) {
        this.decision = decision;
        this.deciderId = deciderId;
        this.deciderName = deciderName;
        this.comment = comment;
        this.decidedAt = at;
    }

    public boolean isDecided() {
        return decision != null;
    }
}
