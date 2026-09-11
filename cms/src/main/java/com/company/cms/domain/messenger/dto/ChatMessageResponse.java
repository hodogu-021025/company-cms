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
        boolean mine,
        // 공지 알림 메시지면 공지 글 id 와 요약 (화면에서 공지 카드로 그린다). 공지가 지워졌으면 noticeDeleted
        Long noticePostId,
        String noticeSummary,
        boolean noticeDeleted
) {
    public static ChatMessageResponse from(ChatMessage message, Long viewerId) {
        Long senderId = message.senderIdOrNull();
        return new ChatMessageResponse(
                message.getId(), message.getRoom().getId(), senderId, message.getSenderName(),
                message.getContent(), message.getCreatedAt(), senderId != null && senderId.equals(viewerId),
                message.getNoticePostId(), message.getNoticeSummary(), message.isNoticeDeleted());
    }
}
