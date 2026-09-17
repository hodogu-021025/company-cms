package com.company.cms.domain.messenger.dto;

import com.company.cms.domain.messenger.entity.ChatMessage;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SendMessageRequest(
        @NotBlank(message = "메시지를 입력해주세요.")
        @Size(max = ChatMessage.MAX_LENGTH, message = "메시지는 2000자 이내여야 합니다.")
        String content,
        // 답장이면 원본 메시지 id (같은 방의 메시지여야 한다). 수정 요청에서는 무시된다
        Long replyToId
) {
}
