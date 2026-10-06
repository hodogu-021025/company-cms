package com.company.cms.domain.approval.dto;

// 참조자로 붙일 사람 (id, 이름)
public record ApprovalPerson(Long id, String fullName) {
}
