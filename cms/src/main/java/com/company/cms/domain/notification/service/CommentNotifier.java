package com.company.cms.domain.notification.service;

import com.company.cms.domain.notification.entity.NotificationType;
import com.company.cms.domain.post.event.CommentPostedEvent;
import com.company.cms.domain.stream.event.IntranetStreamEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

// 댓글 알림: 내 글에 댓글이 달리면 글쓴이에게, 내 댓글에 답글이 달리면 원 댓글 작성자에게 알림 카드에 남긴다 (같은 트랜잭션 안에서).
// 본인이 단 댓글은 알리지 않고, 내 글의 내 댓글에 남이 답하면 답글 알림 하나만 간다
@Component
@RequiredArgsConstructor
public class CommentNotifier {

    private final NotificationService notificationService;
    private final ApplicationEventPublisher eventPublisher;

    @EventListener
    public void onCommentPosted(CommentPostedEvent e) {
        List<Long> recipients = new ArrayList<>();
        String link = "/board/" + e.postId();
        String body = e.commenterLabel() + ": " + e.excerpt();
        if (e.parentAuthorId() != null && !e.parentAuthorId().equals(e.commenterId())) {
            notificationService.notify(e.parentAuthorId(), NotificationType.REPLY, "내 댓글에 답글 · " + e.postTitle(), body, link);
            recipients.add(e.parentAuthorId());
        }
        if (!e.postAuthorId().equals(e.commenterId()) && !recipients.contains(e.postAuthorId())) {
            notificationService.notify(e.postAuthorId(), NotificationType.COMMENT, "내 글에 댓글 · " + e.postTitle(), body, link);
            recipients.add(e.postAuthorId());
        }
        // 받는 사람의 알림 카드를 바로 다시 읽게 한다
        if (!recipients.isEmpty()) {
            eventPublisher.publishEvent(IntranetStreamEvent.notifications(recipients, false));
        }
    }
}
