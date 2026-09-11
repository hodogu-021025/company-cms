package com.company.cms.domain.messenger.dto;

import com.company.cms.domain.messenger.entity.ChatRoomType;

import java.time.LocalDateTime;

// 방 목록 한 줄. 1:1 방은 name 에 상대 이름이, otherOnline/otherLastSeenAt 에 상대의 접속 상태가 들어간다.
// unreadNoticeCount 는 unreadCount 가운데 공지 알림의 수 (버튼 배지를 일반/공지로 나눠 그릴 때 쓴다).
public record ChatRoomSummary(
        Long id,
        ChatRoomType type,
        String name,
        Long otherUserId,
        boolean otherOnline,
        LocalDateTime otherLastSeenAt,
        String lastMessage,
        String lastSenderName,
        LocalDateTime lastMessageAt,
        long unreadCount,
        long unreadNoticeCount
) {
}
