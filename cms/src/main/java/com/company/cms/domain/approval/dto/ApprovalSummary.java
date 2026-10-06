package com.company.cms.domain.approval.dto;

import com.company.cms.domain.approval.entity.ApprovalDocument;
import com.company.cms.domain.approval.entity.ApprovalForm;
import com.company.cms.domain.approval.entity.ApprovalStatus;
import com.company.cms.domain.approval.entity.ApprovalStepRole;

import java.time.LocalDateTime;

// 결재함 목록 한 줄. waitingFor: 진행 중이면 지금 결재할 사람 ("팀장 · 개발팀" / "관리자"), 아니면 null
public record ApprovalSummary(
        Long id,
        String docNo,
        ApprovalForm form,
        String title,
        String drafterName,
        String drafterDepartment,
        ApprovalStatus status,
        String waitingFor,
        Long amount,
        LocalDateTime submittedAt,
        LocalDateTime completedAt,
        LocalDateTime updatedAt
) {
    public static ApprovalSummary from(ApprovalDocument d) {
        String waiting = d.current()
                .map(s -> s.getRole() == ApprovalStepRole.TEAM_LEAD ? "팀장 · " + s.getDepartment() : "관리자")
                .orElse(null);
        return new ApprovalSummary(d.getId(), d.getDocNo(), d.getForm(), d.getTitle(), d.getDrafterName(), d.getDrafterDepartment(),
                d.getStatus(), waiting, d.getAmount(), d.getSubmittedAt(), d.getCompletedAt(), d.getUpdatedAt());
    }
}
