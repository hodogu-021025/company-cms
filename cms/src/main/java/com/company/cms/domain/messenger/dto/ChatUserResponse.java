package com.company.cms.domain.messenger.dto;

// 1:1 대화를 시작할 수 있는 상대(직원·관리자)
public record ChatUserResponse(Long id, String fullName, String department) {
}
