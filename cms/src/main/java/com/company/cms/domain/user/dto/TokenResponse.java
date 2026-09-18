package com.company.cms.domain.user.dto;

// 토큰과 함께 사용자 프로필도 돌려준다 (CurrentUserResponse 참고)
public record TokenResponse(String accessToken, String refreshToken, CurrentUserResponse user) {
}
