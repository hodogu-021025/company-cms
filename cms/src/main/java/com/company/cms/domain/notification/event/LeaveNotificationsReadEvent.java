package com.company.cms.domain.notification.event;

// 알림 카드에서 휴가 알림을 마지막 하나까지 읽었거나 "모두 읽음"을 했을 때 NotificationService 가 발행한다.
// 같은 내용이 STAR Bot 방에도 와 있으므로 봇 방도 끝까지 읽은 것으로 맞춘다 (MessengerService 가 받는다).
public record LeaveNotificationsReadEvent(Long userId) {
}
