package com.company.cms.domain.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// 비밀번호 재설정 3단계: 코드 확인으로 받은 토큰과 새 비밀번호
public record PasswordResetRequest(
        @NotBlank(message = "이메일을 입력해주세요.") @Email(message = "이메일 형식이 올바르지 않습니다.") String email,
        @NotBlank(message = "이메일 인증을 완료해주세요.") String token,
        @NotBlank(message = "새 비밀번호를 입력해주세요.") @Size(min = 8, message = "새 비밀번호는 8자 이상이어야 합니다.") String newPassword
) {
}
