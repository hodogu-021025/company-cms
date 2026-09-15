package com.company.cms.domain.notification.service;

import com.company.cms.domain.notification.dto.NotificationResponse;
import com.company.cms.domain.notification.entity.Notification;
import com.company.cms.domain.notification.entity.NotificationType;
import com.company.cms.domain.notification.event.LeaveNotificationsReadEvent;
import com.company.cms.domain.notification.repository.NotificationRepository;
import com.company.cms.domain.stream.event.IntranetStreamEvent;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

// 인트라넷 알림 카드. 다른 도메인(휴가 등)이 notify 로 남기고, 사용자가 읽으면 카드에서 빠진다.
// 휴가 알림은 STAR Bot 방과 읽음 상태를 맞춘다: 카드에서 다 읽으면 봇 방도 읽음(LeaveNotificationsReadEvent),
// 봇 방을 읽으면 카드의 휴가 알림도 읽음(BotRoomReadListener → markLeaveRead).
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NotificationService {

    // 카드에 한 번에 싣는 최대 건수. 이보다 많이 쌓이면 "모두 읽음"으로 정리한다
    static final int MAX_UNREAD = 50;

    private final NotificationRepository repository;
    private final UserRepository userRepository;
    private final Clock clock;
    private final ApplicationEventPublisher eventPublisher;

    public List<NotificationResponse> unread(Long userId) {
        return repository.findUnread(userId, PageRequest.of(0, MAX_UNREAD)).stream().map(NotificationResponse::from).toList();
    }

    // 사용자를 다시 읽지 않고 참조만 건다 (INSERT 한 번)
    @Transactional
    public void notify(Long userId, NotificationType type, String title, String body, String link) {
        repository.save(new Notification(userRepository.getReferenceById(userId), type, title, body, link, LocalDateTime.now(clock)));
    }

    // 쿼리: 찾기(1) + 읽음 UPDATE(1). 휴가 알림이면 남은 휴가 알림 수(1), 0 이면 봇 방 읽음 UPDATE(1)
    @Transactional
    public void markRead(Long id, Long userId) {
        Notification notification = repository.findOwned(id, userId)
                .orElseThrow(() -> new EntityNotFoundException("알림을 찾을 수 없습니다."));
        boolean wasUnread = notification.getReadAt() == null;
        notification.markRead(LocalDateTime.now(clock));
        // 같은 사람의 다른 탭 알림 카드를 맞춘다
        if (wasUnread) {
            eventPublisher.publishEvent(IntranetStreamEvent.notifications(List.of(userId), false));
        }
        // 휴가 알림을 마지막 하나까지 읽었으면 STAR Bot 방도 끝까지 읽은 것으로 맞춘다 (남은 휴가 알림이 있으면 봇 방은 그대로)
        if (wasUnread && NotificationType.LEAVE.contains(notification.getType())
                && repository.countUnreadOfTypes(userId, NotificationType.LEAVE) == 0) {
            eventPublisher.publishEvent(new LeaveNotificationsReadEvent(userId));
        }
    }

    // 쿼리: 읽음 UPDATE(1), 실제로 읽은 게 있으면 봇 방 읽음 UPDATE(1)
    @Transactional
    public int markAllRead(Long userId) {
        int updated = repository.markAllRead(userId, LocalDateTime.now(clock));
        // 지금 알림은 모두 휴가 알림이라 하나라도 읽었으면 봇 방도 맞춘다
        if (updated > 0) {
            eventPublisher.publishEvent(new LeaveNotificationsReadEvent(userId));
            eventPublisher.publishEvent(IntranetStreamEvent.notifications(List.of(userId), false));
        }
        return updated;
    }

    // STAR Bot 방을 읽었을 때 (BotRoomReadListener). 이벤트를 다시 내지 않는다
    @Transactional
    public void markLeaveRead(Long userId) {
        int updated = repository.markReadOfTypes(userId, NotificationType.LEAVE, LocalDateTime.now(clock));
        if (updated > 0) {
            eventPublisher.publishEvent(IntranetStreamEvent.notifications(List.of(userId), false));
        }
    }
}
