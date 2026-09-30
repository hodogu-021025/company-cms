package com.company.cms.domain.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// 마이페이지에서 본인이 고칠 수 있는 항목. 아이디·권한·플랜은 여기서 바꾸지 않는다.
// 이메일을 다른 주소로 바꿀 때는 가입 때와 같은 인증(코드 발송 → 확인)으로 받은 토큰이 있어야 한다
public record ProfileUpdateRequest(
        @NotBlank(message = "이름을 입력해주세요.") @Size(max = 50, message = "이름은 50자 이하여야 합니다.") String fullName,
        @NotBlank(message = "이메일을 입력해주세요.") @Email(message = "이메일 형식이 올바르지 않습니다.")
        @Size(max = 100, message = "이메일은 100자 이하여야 합니다.") String email,
        @NotBlank(message = "전화번호를 입력해주세요.") @Size(max = 20, message = "전화번호는 20자 이하여야 합니다.") String phoneNumber,
        String emailVerificationToken,
        // 이메일을 바꿀 때만 필요 (그대로면 비워 둔다)
        String currentPassword
) {
}
