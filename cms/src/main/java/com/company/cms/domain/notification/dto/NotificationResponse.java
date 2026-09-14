package com.company.cms.domain.notification.dto;

import com.company.cms.domain.notification.entity.Notification;
import com.company.cms.domain.notification.entity.NotificationType;

import java.time.LocalDateTime;

public record NotificationResponse(Long id, NotificationType type, String title, String body, String link, LocalDateTime createdAt) {

    public static NotificationResponse from(Notification n) {
        return new NotificationResponse(n.getId(), n.getType(), n.getTitle(), n.getBody(), n.getLink(), n.getCreatedAt());
    }
}
