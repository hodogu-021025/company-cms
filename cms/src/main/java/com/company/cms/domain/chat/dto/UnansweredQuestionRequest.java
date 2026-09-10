package com.company.cms.domain.chat.dto;

import com.company.cms.domain.chat.entity.ChatUnansweredQuestion;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UnansweredQuestionRequest(
        @NotBlank(message = "질문이 비어 있습니다.")
        @Size(max = ChatUnansweredQuestion.MAX_LENGTH, message = "질문은 300자 이내여야 합니다.")
        String question
) {
}
