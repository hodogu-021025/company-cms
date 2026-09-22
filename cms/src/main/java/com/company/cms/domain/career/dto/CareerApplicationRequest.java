package com.company.cms.domain.career.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

// 지원서 접수 (multipart 의 "request" JSON 부분. 파일은 "file" 부분으로 따로 온다).
// 지원자 이름·이메일·연락처는 로그인 계정에서 가져오므로 받지 않는다
public record CareerApplicationRequest(
        @NotBlank(message = "지원할 공고를 골라주세요.") @Pattern(regexp = "[a-z]{1,20}", message = "직군이 올바르지 않습니다.") String postingGroup,
        @NotBlank(message = "지원할 공고를 골라주세요.") @Pattern(regexp = "[a-z0-9-]{1,80}", message = "공고가 올바르지 않습니다.") String postingId,
        @NotBlank(message = "지원할 공고를 골라주세요.") @Size(max = 150) String postingTitle,
        @Size(max = 2000, message = "하고 싶은 말은 2000자까지 적을 수 있습니다.") String message
) {
}
