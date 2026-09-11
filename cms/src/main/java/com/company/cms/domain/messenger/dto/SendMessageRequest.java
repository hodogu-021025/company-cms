package com.company.cms.domain.messenger.dto;

import com.company.cms.domain.messenger.entity.ChatMessage;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SendMessageRequest(
        @NotBlank(message = "메시지를 입력해주세요.")
        @Size(max = ChatMessage.MAX_LENGTH, message = "메시지는 2000자 이내여야 합니다.")
        String content
) {
}
