package com.company.cms.domain.inquiry.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// REQ-INQ-01: 이름, 이메일, 연락처, 제목, 본문은 필수 입력값이어야 하며, 이메일 형식 유효성 검사를 수행해야 한다.
public record InquiryCreateRequest(
        @NotBlank(message = "이름을 입력해주세요.") @Size(max = 50, message = "이름은 50자까지 적을 수 있습니다.") String inquirerName,
        @NotBlank(message = "이메일을 입력해주세요.") @Email(message = "이메일 형식이 올바르지 않습니다.") @Size(max = 100, message = "이메일은 100자까지 적을 수 있습니다.") String email,
        @NotBlank(message = "연락처를 입력해주세요.") @Size(max = 30, message = "연락처는 30자까지 적을 수 있습니다.") String phone,
        @NotBlank(message = "제목을 입력해주세요.") @Size(max = 200, message = "제목은 200자까지 적을 수 있습니다.") String subject,
        @NotBlank(message = "내용을 입력해주세요.") @Size(max = 5000, message = "내용은 5000자까지 적을 수 있습니다.") String message
) {
}
