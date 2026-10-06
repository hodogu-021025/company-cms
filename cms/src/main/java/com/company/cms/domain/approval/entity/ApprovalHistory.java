package com.company.cms.domain.approval.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

// 처리 이력 한 줄 (쌓기만 하고 고치지 않는다)
@Entity
@Table(name = "approval_history")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ApprovalHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "history_id")
    private Long id;

    @Column(name = "document_id", nullable = false)
    private Long documentId;

    @Enumerated(EnumType.STRING)
    @Column(name = "action", length = 20, nullable = false)
    private ApprovalAction action;

    @Column(name = "actor_id")
    private Long actorId;

    @Column(name = "actor_name", length = 50, nullable = false)
    private String actorName;

    @Column(name = "comment", length = ApprovalStep.MAX_COMMENT)
    private String comment;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public ApprovalHistory(Long documentId, ApprovalAction action, Long actorId, String actorName, String comment, LocalDateTime createdAt) {
        this.documentId = documentId;
        this.action = action;
        this.actorId = actorId;
        this.actorName = actorName;
        this.comment = comment;
        this.createdAt = createdAt;
    }
}
