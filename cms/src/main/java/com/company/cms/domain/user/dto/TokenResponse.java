package com.company.cms.domain.user.dto;

// 토큰과 함께 사용자 프로필도 돌려준다 (CurrentUserResponse 참고)
// persistent: 로그인 유지 쿠키를 7일짜리로 줄지(자동 로그인) 브라우저 세션 쿠키로 줄지
public record TokenResponse(String accessToken, String refreshToken, CurrentUserResponse user, boolean persistent) {
}
