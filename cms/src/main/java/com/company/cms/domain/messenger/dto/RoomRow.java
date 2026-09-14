package com.company.cms.domain.messenger.dto;

import java.time.LocalDateTime;

import com.company.cms.domain.messenger.entity.ChatMessage;
import com.company.cms.domain.messenger.entity.ChatRoom;
import com.company.cms.domain.user.entity.User;

// 방 목록 한 줄을 만드는 데 필요한 것을 쿼리 한 번에 실어 오는 프로젝션.
// other 는 1:1 방의 상대(전체 방은 null), last 는 마지막 메시지(없으면 null), unreadNoticeCount 는 unreadCount 중 공지 알림 수.
// pinnedAt 은 내가 이 방을 상단 고정한 시각(안 했으면 null).
public record RoomRow(ChatRoom room, User other, ChatMessage last, Long unreadCount, Long unreadNoticeCount, LocalDateTime pinnedAt) {
}
