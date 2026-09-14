package com.company.cms.domain.leave.entity;

// 승인 차례. 팀장 → 관리자 순으로 가고, 끝나면(승인·반려·취소) DONE
public enum LeaveStep {
    TEAM_LEAD, ADMIN, DONE
}
