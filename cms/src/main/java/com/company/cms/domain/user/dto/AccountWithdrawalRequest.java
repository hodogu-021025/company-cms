package com.company.cms.domain.user.dto;

import jakarta.validation.constraints.NotBlank;

// 계정 탈퇴: 본인 확인용 현재 비밀번호
public record AccountWithdrawalRequest(
        @NotBlank(message = "비밀번호를 입력해주세요.") String password
) {
}
