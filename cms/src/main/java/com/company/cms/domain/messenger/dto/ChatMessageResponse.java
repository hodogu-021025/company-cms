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
        boolean deleted,
        // 답장이면 원본의 요약 (원본이 지워졌으면 null)
        ReplyPreview replyTo,
        // 이 메시지를 아직 읽지 않은 다른 참여자 수. 내가 보낸 메시지 옆에 숫자로 보이고 모두 읽으면 사라진다
        int unreadBy
) {
    // 답장 말풍선 위에 붙는 원본 요약. 본문은 앞부분만 잘라 보낸다
    public record ReplyPreview(Long id, String senderName, String content, boolean deleted) {
        private static final int PREVIEW_LENGTH = 80;

        static ReplyPreview from(ChatMessage original) {
            if (original == null) return null;
            String text = original.getContent();
            if (text.length() > PREVIEW_LENGTH) text = text.substring(0, PREVIEW_LENGTH) + "…";
            return new ReplyPreview(original.getId(), original.getSenderName(), text, original.isDeleted());
        }
    }

    public static ChatMessageResponse from(ChatMessage message, Long viewerId) {
        return from(message, viewerId, 0);
    }

    public static ChatMessageResponse from(ChatMessage message, Long viewerId, int unreadBy) {
        Long senderId = message.senderIdOrNull();
        return new ChatMessageResponse(
                message.getId(), message.getRoom().getId(), senderId, message.getSenderName(),
                message.getContent(), message.getCreatedAt(), senderId != null && senderId.equals(viewerId),
                message.getNoticePostId(), message.getNoticeSummary(),
                ChatAttachmentResponse.from(message),
                message.getEditedAt(), message.isDeleted(),
                ReplyPreview.from(message.getReplyTo()), unreadBy);
    }
}
