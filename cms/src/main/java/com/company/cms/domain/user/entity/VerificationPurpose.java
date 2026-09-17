package com.company.cms.domain.user.entity;

// 이메일 인증코드의 용도. 용도가 다르면 코드·토큰도 서로 통하지 않는다
public enum VerificationPurpose {
    SIGNUP, PASSWORD_RESET
}
