package com.company.cms.domain.approval.dto;

import com.company.cms.domain.approval.entity.ApprovalAction;
import com.company.cms.domain.approval.entity.ApprovalDecision;
import com.company.cms.domain.approval.entity.ApprovalForm;
import com.company.cms.domain.approval.entity.ApprovalStatus;
import com.company.cms.domain.approval.entity.ApprovalStepRole;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// 결재 문서 상세: 본문, 결재선, 참조자, 처리 이력, 첨부, 그리고 보는 사람이 할 수 있는 동작
public record ApprovalDetail(
        Long id,
        String docNo,
        ApprovalForm form,
        String title,
        String content,
        Long amount,
        LocalDate expenseDate,
        String payee,
        Long drafterId,
        String drafterName,
        String drafterDepartment,
        ApprovalStatus status,
        Integer currentStep,
        LocalDateTime submittedAt,
        LocalDateTime completedAt,
        LocalDateTime createdAt,
        List<Step> steps,
        List<Cc> ccs,
        List<History> history,
        List<Attachment> attachments,
        Permissions permissions
) {
    public record Step(int order, ApprovalStepRole role, String department, ApprovalDecision decision,
                       String deciderName, LocalDateTime decidedAt, String comment, boolean current) {
    }

    public record Cc(Long userId, String name) {
    }

    public record History(ApprovalAction action, String actorName, String comment, LocalDateTime createdAt) {
    }

    public record Attachment(Long id, String filename, long size) {
    }

    // edit: 본문·참조자·첨부 고치기, delete: 임시저장 삭제, submit: 상신, withdraw: 회수, decide: 승인·반려, copy: 이 내용으로 새로 기안
    public record Permissions(boolean edit, boolean delete, boolean submit, boolean withdraw, boolean decide, boolean copy) {
    }
}
