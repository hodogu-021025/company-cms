package com.company.cms.domain.notification.service;

import com.company.cms.domain.post.event.NoticeDeletedEvent;
import com.company.cms.domain.post.event.NoticePublishedEvent;
import com.company.cms.domain.post.event.NoticeUpdatedEvent;
import com.company.cms.domain.stream.event.IntranetStreamEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

// 공지가 게시·수정·삭제되면 연결된 직원 전원의 알림 카드를 다시 읽게 한다.
// 공지 알림은 행으로 남기지 않고 NotificationService 가 "아직 안 읽은 최근 공지"를 그때그때 계산하므로 신호만 보내면 된다
@Component
@RequiredArgsConstructor
public class NoticeNotifier {

    private final ApplicationEventPublisher eventPublisher;

    @EventListener
    public void onPublished(NoticePublishedEvent event) {
        eventPublisher.publishEvent(IntranetStreamEvent.notificationsToAllStaff());
    }

    @EventListener
    public void onUpdated(NoticeUpdatedEvent event) {
        eventPublisher.publishEvent(IntranetStreamEvent.notificationsToAllStaff());
    }

    @EventListener
    public void onDeleted(NoticeDeletedEvent event) {
        eventPublisher.publishEvent(IntranetStreamEvent.notificationsToAllStaff());
    }
}
