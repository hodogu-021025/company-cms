package com.company.cms.domain.approval.entity;

// DRAFT 임시저장 → (상신) IN_PROGRESS → APPROVED / REJECTED.
// 아무도 결재하기 전이면 기안자가 회수(WITHDRAWN)해 고친 뒤 다시 상신할 수 있다
public enum ApprovalStatus {
    DRAFT, IN_PROGRESS, APPROVED, REJECTED, WITHDRAWN;

    // 본문·첨부·참조자를 고칠 수 있는 상태
    public boolean editable() {
        return this == DRAFT || this == WITHDRAWN;
    }
}
