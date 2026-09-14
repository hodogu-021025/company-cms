package com.company.cms.domain.messenger.event;

// 사용자가 STAR Bot 방에서 새 메시지를 읽었을 때(읽은 위치가 앞으로 움직였을 때만) MessengerService 가 발행한다.
// STAR Bot 은 휴가 알림만 보내므로, 알림 카드의 휴가 알림도 읽음으로 맞춘다 (notification 도메인이 받는다).
public record BotRoomReadEvent(Long userId) {
}
