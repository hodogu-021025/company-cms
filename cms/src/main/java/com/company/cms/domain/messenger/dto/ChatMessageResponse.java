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
        // 공지 알림 메시지면 공지 글 id 와 요약 (화면에서 공지 카드로 그린다)
        Long noticePostId,
        String noticeSummary,
        // 붙은 파일 (없으면 null)
        ChatAttachmentResponse attachment,
        // 보낸 사람이 고친 시각 (안 고쳤으면 null → 화면에 "수정됨" 표시 없음)
        LocalDateTime editedAt,
        // 소프트 삭제된 메시지 (본문은 "삭제된 메시지입니다", 첨부 없음)
        boolean deleted
) {
    public static ChatMessageResponse from(ChatMessage message, Long viewerId) {
        Long senderId = message.senderIdOrNull();
        return new ChatMessageResponse(
                message.getId(), message.getRoom().getId(), senderId, message.getSenderName(),
                message.getContent(), message.getCreatedAt(), senderId != null && senderId.equals(viewerId),
                message.getNoticePostId(), message.getNoticeSummary(),
                ChatAttachmentResponse.from(message),
                message.getEditedAt(), message.isDeleted());
    }
}
