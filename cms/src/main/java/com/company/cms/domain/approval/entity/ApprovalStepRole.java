package com.company.cms.domain.approval.entity;

// 결재 단계의 결재자: 기안자 부서의 팀장, 또는 관리자 (휴가 승인과 같은 규칙)
public enum ApprovalStepRole {
    TEAM_LEAD, ADMIN
}
