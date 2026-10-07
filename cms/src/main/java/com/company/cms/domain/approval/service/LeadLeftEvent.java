package com.company.cms.domain.approval.service;

// 그 부서의 팀장이 결재할 수 없게 됐을 수 있다 (팀장이 잠김·팀장 권한을 잃음·다른 부서로 옮김).
// 커밋 뒤 ApprovalLeadListener 가 그 부서의 팀장 단계에 멈춘 결재 문서를 찾아 관리자에게 대신 결재를 요청한다
public record LeadLeftEvent(String department) {
}
