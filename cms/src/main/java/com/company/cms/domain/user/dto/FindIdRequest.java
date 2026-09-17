package com.company.cms.domain.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

// 아이디 찾기: 가입 이메일로 아이디를 보내 달라는 요청
public record FindIdRequest(
        @NotBlank(message = "이메일을 입력해주세요.") @Email(message = "이메일 형식이 올바르지 않습니다.") String email
) {
}
