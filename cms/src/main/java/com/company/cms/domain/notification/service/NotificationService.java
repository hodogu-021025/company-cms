package com.company.cms.domain.notification.service;

import com.company.cms.domain.notification.dto.NotificationResponse;
import com.company.cms.domain.notification.entity.Notification;
import com.company.cms.domain.notification.entity.NotificationType;
import com.company.cms.domain.notification.event.LeaveNotificationsReadEvent;
import com.company.cms.domain.notification.repository.NotificationRepository;
import com.company.cms.domain.post.dto.PostSummary;
import com.company.cms.domain.post.entity.PostTag;
import com.company.cms.domain.post.repository.PostReadRepository;
import com.company.cms.domain.post.repository.PostRepository;
import com.company.cms.domain.post.service.PostService;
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
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;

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
    private final PostRepository postRepository;
    private final PostReadRepository postReadRepository;
    private final Clock clock;
    private final ApplicationEventPublisher eventPublisher;

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(NotificationService.class);

    // 읽은 알림을 남겨 두는 날 수 (그 뒤에는 purgeOldRead 가 지운다)
    @org.springframework.beans.factory.annotation.Value("${app.notifications.retention-days:90}")
    private int retentionDays = 90;

    // 저장된 알림(휴가 결과)과 공지 알림을 합쳐 최신이 먼저. 공지 알림은 "아직 열어 보지 않은, 게시 3일 안의 공지"(목록의 N 표시)를
    // 글·읽음 기록에서 그때그때 계산한다. 공지를 열어 보면(post_reads) 저절로 빠진다
    public List<NotificationResponse> unread(Long userId, boolean isAdmin) {
        List<NotificationResponse> stored = repository.findUnread(userId, PageRequest.of(0, MAX_UNREAD)).stream().map(NotificationResponse::from).toList();
        List<NotificationResponse> notices = unreadNotices(userId, isAdmin).stream().map(NotificationService::noticeResponse).toList();
        if (notices.isEmpty()) return stored;
        return Stream.concat(stored.stream(), notices.stream())
                .sorted(Comparator.comparing(NotificationResponse::createdAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .limit(MAX_UNREAD)
                .toList();
    }

    // 관리자는 모든 팀 공지, 직원은 본인 부서 팀 공지까지
    private List<PostSummary> unreadNotices(Long userId, boolean isAdmin) {
        String team = isAdmin ? null : userRepository.findDepartmentById(userId).orElse(null);
        return postRepository.findUnreadRecentNotices(PostService.NOTICE_CATEGORY_SLUG, userId,
                LocalDateTime.now(clock).minus(PostService.NEW_WINDOW), team, isAdmin);
    }

    // 카드 한 줄: 제목 줄은 종류("새 공지" / "팀 공지 · 부서"), 본문은 말머리를 붙인 글 제목. 누르면 공지 상세(인트라넷 경로)로
    private static NotificationResponse noticeResponse(PostSummary post) {
        String title = post.team() == null ? "새 공지" : "팀 공지 · " + post.team();
        String body = (post.tag() == PostTag.NOTICE ? "" : "[" + post.tag().label() + "] ") + post.title();
        return new NotificationResponse(null, NotificationType.NOTICE, title, body, "/board/" + post.id(), post.publishedAt(), post.id());
    }

    // 공지 알림을 눌렀을 때: 읽음 기록을 남겨 카드(와 목록의 N)에서 뺀다. 이미 읽었으면 아무 일도 없다
    @Transactional
    public void markNoticeRead(Long postId, Long userId) {
        if (postReadRepository.insertIgnore(postId, userId) > 0) {
            eventPublisher.publishEvent(IntranetStreamEvent.notifications(List.of(userId), false));
        }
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
        // 봇 방에도 간 알림(휴가·근태 정정 결과)을 마지막 하나까지 읽었으면 STAR Bot 방도 끝까지 읽은 것으로 맞춘다
        if (wasUnread && NotificationType.BOT_ROOM.contains(notification.getType())
                && repository.countUnreadOfTypes(userId, NotificationType.BOT_ROOM) == 0) {
            eventPublisher.publishEvent(new LeaveNotificationsReadEvent(userId));
        }
    }

    // 쿼리: 읽음 UPDATE(1), 실제로 읽은 게 있으면 봇 방 읽음 UPDATE(1). 안 읽은 공지가 있으면 그 글마다 읽음 기록 INSERT(1)
    @Transactional
    public int markAllRead(Long userId, boolean isAdmin) {
        int updated = repository.markAllRead(userId, LocalDateTime.now(clock));
        // 저장된 알림은 모두 휴가 알림이라 하나라도 읽었으면 봇 방도 맞춘다
        if (updated > 0) {
            eventPublisher.publishEvent(new LeaveNotificationsReadEvent(userId));
        }
        int noticesRead = 0;
        for (PostSummary post : unreadNotices(userId, isAdmin)) {
            noticesRead += postReadRepository.insertIgnore(post.id(), userId);
        }
        if (updated + noticesRead > 0) {
            eventPublisher.publishEvent(IntranetStreamEvent.notifications(List.of(userId), false));
        }
        return updated + noticesRead;
    }

    // 읽은 지 retentionDays 가 지난 알림을 지운다 (매일 새벽). 안 읽은 알림과 공지 알림(글에서 계산)은 건드리지 않는다
    @Transactional
    public int purgeOldRead() {
        return purgeReadBefore(LocalDateTime.now(clock).minusDays(retentionDays));
    }

    @Transactional
    public int purgeReadBefore(LocalDateTime before) {
        int deleted = repository.deleteReadBefore(before);
        if (deleted > 0) log.info("읽은 지 {}일이 지난 알림 {}건을 지웠습니다.", retentionDays, deleted);
        return deleted;
    }

    // STAR Bot 방을 읽었을 때 (BotRoomReadListener). 이벤트를 다시 내지 않는다
    @Transactional
    public void markLeaveRead(Long userId) {
        int updated = repository.markReadOfTypes(userId, NotificationType.BOT_ROOM, LocalDateTime.now(clock));
        if (updated > 0) {
            eventPublisher.publishEvent(IntranetStreamEvent.notifications(List.of(userId), false));
        }
    }
}
