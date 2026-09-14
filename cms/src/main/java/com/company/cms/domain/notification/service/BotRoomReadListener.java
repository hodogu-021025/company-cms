package com.company.cms.domain.notification.service;

import com.company.cms.domain.messenger.event.BotRoomReadEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

// 채팅에서 STAR Bot 방을 읽으면 알림 카드의 휴가 알림도 읽음으로 맞춘다 (같은 트랜잭션, UPDATE 한 번).
// 여기서는 이벤트를 다시 내지 않아 채팅 ↔ 알림 사이에 되돌이 호출이 생기지 않는다.
@Component
@RequiredArgsConstructor
public class BotRoomReadListener {

    private final NotificationService notificationService;

    @EventListener
    public void onBotRoomRead(BotRoomReadEvent event) {
        notificationService.markLeaveRead(event.userId());
    }
}
