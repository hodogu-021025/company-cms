package com.company.cms.domain.attendance.dto;

import java.time.LocalDateTime;

// 팀 근태 표의 한 사람 (직원·팀장·관리자). createdAt 은 결근 계산의 입사일
public record TeamMemberRow(Long id, String fullName, String department, LocalDateTime createdAt) {
}
