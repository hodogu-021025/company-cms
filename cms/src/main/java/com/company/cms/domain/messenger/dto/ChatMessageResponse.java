package com.company.cms.domain.messenger.dto;

import com.company.cms.domain.messenger.entity.ChatMessage;

import java.time.LocalDateTime;

public record ChatMessageResponse(
        Long id,
        Long roomId,
        Long senderId,
        String senderName,
        String content,
        LocalDateTime createdAt,
        // 요청한 사람이 보낸 메시지인지 (화면에서 오른쪽 정렬)
        boolean mine
) {
    public static ChatMessageResponse from(ChatMessage message, Long viewerId) {
        Long senderId = message.senderIdOrNull();
        return new ChatMessageResponse(
                message.getId(), message.getRoom().getId(), senderId, message.getSenderName(),
                message.getContent(), message.getCreatedAt(), senderId != null && senderId.equals(viewerId));
    }
}
