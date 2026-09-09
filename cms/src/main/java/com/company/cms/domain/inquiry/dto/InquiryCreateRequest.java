package com.company.cms.domain.inquiry.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

// REQ-INQ-01: 이름, 이메일, 연락처, 제목, 본문은 필수 입력값이어야 하며, 이메일 형식 유효성 검사를 수행해야 한다.
public record InquiryCreateRequest(
        @NotBlank(message = "이름을 입력해주세요.") String inquirerName,
        @NotBlank(message = "이메일을 입력해주세요.") @Email(message = "이메일 형식이 올바르지 않습니다.") String email,
        @NotBlank(message = "연락처를 입력해주세요.") String phone,
        @NotBlank(message = "제목을 입력해주세요.") String subject,
        @NotBlank(message = "내용을 입력해주세요.") String message
) {
}
