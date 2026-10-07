package com.company.cms.domain.approval.dto;

// 참조자 후보 (작성 화면): 사용 중인 직원·팀장·관리자. 부서가 없으면 department 는 null
public record ApprovalCcCandidate(Long id, String name, String department) {
}
