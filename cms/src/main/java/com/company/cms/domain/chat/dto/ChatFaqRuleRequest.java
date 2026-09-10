package com.company.cms.domain.chat.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

public record ChatFaqRuleRequest(
        @NotEmpty(message = "키워드를 하나 이상 입력해주세요.")
        List<@NotBlank(message = "빈 키워드는 넣을 수 없습니다.") @Size(max = 50, message = "키워드는 50자 이내여야 합니다.") String> keywords,
        @NotBlank(message = "답변을 입력해주세요.") @Size(max = 2000, message = "답변은 2000자 이내여야 합니다.") String answer,
        @Size(max = 50, message = "링크 이름은 50자 이내여야 합니다.") String linkLabel,
        @Size(max = 200, message = "링크 주소는 200자 이내여야 합니다.") String linkTo,
        Boolean active,
        // 미응답 질문 목록에서 "답변 만들기"로 등록할 때, 규칙 저장과 함께 지울 질문 묶음(정규화된 질문)
        String resolveQuestion
) {
    public boolean isActive() {
        return active == null || active;
    }
}
