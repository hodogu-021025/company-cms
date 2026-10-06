package com.company.cms.domain.chat.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

public record ChatFaqRuleRequest(
        @NotEmpty(message = "키워드를 하나 이상 입력해주세요.")
        @Size(max = 20, message = "키워드는 20개까지 넣을 수 있습니다.")
        List<@NotBlank(message = "빈 키워드는 넣을 수 없습니다.") @Size(min = 2, max = 50, message = "키워드는 2자 이상 50자 이내여야 합니다. 한 글자 키워드는 거의 모든 질문에 걸립니다.")
             @Pattern(regexp = "^[^,]*$", message = "키워드에는 쉼표를 넣을 수 없습니다. 쉼표로 나눠 따로 입력해주세요.") String> keywords,
        @NotBlank(message = "답변을 입력해주세요.") @Size(max = 2000, message = "답변은 2000자 이내여야 합니다.") String answer,
        @Size(max = 50, message = "링크 이름은 50자 이내여야 합니다.") String linkLabel,
        // 챗봇의 링크 칩은 사이트 안 이동만 한다: "/" 로 시작하는 경로만 받는다 (외부 주소·"//host" 는 막는다)
        @Size(max = 200, message = "링크 주소는 200자 이내여야 합니다.")
        @Pattern(regexp = "^$|^/(?!/)\\S*$", message = "링크 주소는 /mypage 처럼 사이트 안 경로로 입력해주세요.") String linkTo,
        Boolean active,
        // 미응답 질문 목록에서 "답변 만들기"로 등록할 때, 규칙 저장과 함께 지울 질문 묶음(정규화된 질문)
        String resolveQuestion
) {
    public boolean isActive() {
        return active == null || active;
    }
}
