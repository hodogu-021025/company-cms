package com.company.cms.domain.inquiry.dto;

import jakarta.validation.constraints.NotBlank;

public record InquiryAnswerRequest(
        @NotBlank(message = "답변 내용을 입력해주세요.")
        @jakarta.validation.constraints.Size(max = 5000, message = "답변은 5000자까지 적을 수 있습니다.") String answerContent) {
}
