package com.company.cms.domain.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record SignupRequest(
        // 영문으로 시작하는 4~30자 영문·숫자·밑줄. 숫자만으로 된 아이디는 받지 않는다
        @NotBlank(message = "아이디를 입력해주세요.")
        @Pattern(regexp = "[A-Za-z][A-Za-z0-9_]{3,29}", message = "아이디는 영문으로 시작하는 4~30자의 영문·숫자·밑줄(_)로 입력해주세요.")
        String username,
        @NotBlank(message = "비밀번호를 입력해주세요.") @Size(min = 8, message = "비밀번호는 8자 이상이어야 합니다.") String password,
        @NotBlank(message = "이름을 입력해주세요.") String fullName,
        // 가입 때는 하이픈 없이 010으로 시작하는 휴대폰 번호 11자리만 받는다. 저장은 지금처럼 010-1234-5678 형태로 바꿔서 한다
        @NotBlank(message = "전화번호를 입력해주세요.")
        @Pattern(regexp = "010\\d{8}", message = "전화번호는 010으로 시작하는 숫자 11자리로 입력해주세요. (예: 01012345678)")
        String phoneNumber,
        @NotBlank(message = "이메일을 입력해주세요.") @Email(message = "이메일 형식이 올바르지 않습니다.") String email,
        // 이메일 인증코드를 맞힌 뒤 /api/auth/email/verify 가 돌려준 토큰. 가입 이메일과 짝이 맞아야 한다
        @NotBlank(message = "이메일 인증을 완료해주세요.") String emailVerificationToken
) {
}
