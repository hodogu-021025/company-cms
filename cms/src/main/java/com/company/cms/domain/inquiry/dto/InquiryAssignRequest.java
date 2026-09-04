package com.company.cms.domain.inquiry.dto;

import jakarta.validation.constraints.NotNull;

public record InquiryAssignRequest(@NotNull(message = "담당자를 선택해주세요.") Long employeeId) {
}
