package com.company.cms.domain.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

// 회원가입 이메일 인증코드 확인 요청
public record EmailVerifyRequest(
        @NotBlank(message = "이메일을 입력해주세요.") @Email(message = "이메일 형식이 올바르지 않습니다.") String email,
        @NotBlank(message = "인증코드를 입력해주세요.") @Pattern(regexp = "\\s*\\d{6}\\s*", message = "인증코드는 숫자 6자리입니다.") String code
) {
}
