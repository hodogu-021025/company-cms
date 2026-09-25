package com.company.cms.domain.notification.dto;

import com.company.cms.domain.notification.entity.Notification;
import com.company.cms.domain.notification.entity.NotificationType;

import java.time.LocalDateTime;

// id 는 저장된 알림의 번호. 공지 알림(NOTICE)은 저장하지 않고 글에서 계산하므로 id 가 null 이고 postId 가 있다
public record NotificationResponse(Long id, NotificationType type, String title, String body, String link, LocalDateTime createdAt, Long postId) {

    public static NotificationResponse from(Notification n) {
        return new NotificationResponse(n.getId(), n.getType(), n.getTitle(), n.getBody(), n.getLink(), n.getCreatedAt(), null);
    }
}
