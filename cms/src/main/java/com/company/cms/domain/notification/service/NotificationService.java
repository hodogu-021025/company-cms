package com.company.cms.domain.notification.service;

import com.company.cms.domain.notification.dto.NotificationResponse;
import com.company.cms.domain.notification.entity.Notification;
import com.company.cms.domain.notification.entity.NotificationType;
import com.company.cms.domain.notification.repository.NotificationRepository;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

// 인트라넷 알림 카드. 다른 도메인(휴가 등)이 notify 로 남기고, 사용자가 읽으면 카드에서 빠진다.
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NotificationService {

    // 카드에 한 번에 싣는 최대 건수. 이보다 많이 쌓이면 "모두 읽음"으로 정리한다
    static final int MAX_UNREAD = 50;

    private final NotificationRepository repository;
    private final UserRepository userRepository;
    private final Clock clock;

    public List<NotificationResponse> unread(Long userId) {
        return repository.findUnread(userId, PageRequest.of(0, MAX_UNREAD)).stream().map(NotificationResponse::from).toList();
    }

    // 사용자를 다시 읽지 않고 참조만 건다 (INSERT 한 번)
    @Transactional
    public void notify(Long userId, NotificationType type, String title, String body, String link) {
        repository.save(new Notification(userRepository.getReferenceById(userId), type, title, body, link, LocalDateTime.now(clock)));
    }

    @Transactional
    public void markRead(Long id, Long userId) {
        repository.findOwned(id, userId)
                .orElseThrow(() -> new EntityNotFoundException("알림을 찾을 수 없습니다."))
                .markRead(LocalDateTime.now(clock));
    }

    @Transactional
    public int markAllRead(Long userId) {
        return repository.markAllRead(userId, LocalDateTime.now(clock));
    }
}
