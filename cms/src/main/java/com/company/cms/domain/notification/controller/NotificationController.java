package com.company.cms.domain.notification.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.notification.dto.NotificationResponse;
import com.company.cms.domain.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

// 인트라넷 왼쪽 알림 카드. /api/intranet/** 이라 직원·관리자만 쓴다.
@RestController
@RequestMapping("/api/intranet/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationService notificationService;

    // 읽지 않은 알림 (최신이 먼저)
    @GetMapping
    public ResponseEntity<List<NotificationResponse>> unread(@AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(notificationService.unread(me.userId(), me.isAdmin()));
    }

    @PostMapping("/{id}/read")
    public ResponseEntity<Void> read(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser me) {
        notificationService.markRead(id, me.userId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/read-all")
    public ResponseEntity<Map<String, Integer>> readAll(@AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(Map.of("updated", notificationService.markAllRead(me.userId(), me.isAdmin())));
    }

    // 공지 알림을 눌렀을 때: 그 공지를 읽은 것으로 기록한다 (카드와 목록의 N 에서 빠진다)
    @PostMapping("/notice/{postId}/read")
    public ResponseEntity<Void> readNotice(@PathVariable Long postId, @AuthenticationPrincipal AuthenticatedUser me) {
        notificationService.markNoticeRead(postId, me.userId());
        return ResponseEntity.noContent().build();
    }
}
