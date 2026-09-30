package com.company.cms.domain.user.dto;

import jakarta.validation.constraints.NotBlank;

public record LoginRequest(
        @NotBlank(message = "아이디를 입력해주세요.") String username,
        @NotBlank(message = "비밀번호를 입력해주세요.") String password,
        // 자동 로그인. false 면 로그인 유지 쿠키를 브라우저를 닫으면 사라지는 세션 쿠키로 준다 (없으면 예전처럼 7일)
        Boolean rememberMe
) {
    public LoginRequest(String username, String password) {
        this(username, password, null);
    }

    public boolean persistent() {
        return rememberMe == null || rememberMe;
    }
}
