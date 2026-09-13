package com.company.cms.domain.messenger.service;

import com.company.cms.domain.messenger.dto.ChatMessageResponse;
import com.company.cms.domain.messenger.dto.ChatRoomSummary;
import com.company.cms.domain.messenger.dto.ChatUserResponse;
import com.company.cms.domain.messenger.dto.RoomRow;
import com.company.cms.domain.messenger.dto.UnreadCounts;
import com.company.cms.domain.messenger.entity.ChatMessage;
import com.company.cms.domain.messenger.entity.ChatRoom;
import com.company.cms.domain.messenger.entity.ChatRoomMember;
import com.company.cms.domain.messenger.entity.ChatRoomMemberId;
import com.company.cms.domain.messenger.entity.ChatRoomType;
import com.company.cms.domain.messenger.repository.ChatMessageRepository;
import com.company.cms.domain.messenger.repository.ChatRoomMemberRepository;
import com.company.cms.domain.messenger.repository.ChatRoomRepository;
import com.company.cms.domain.post.event.NoticeDeletedEvent;
import com.company.cms.domain.post.event.NoticePublishedEvent;
import com.company.cms.domain.post.event.NoticeUpdatedEvent;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserStatus;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

// 사내 채팅. 직원·관리자만 쓴다(컨트롤러 경로 /api/intranet/** 이 막아 준다).
// 실시간 전송 대신 화면이 몇 초마다 새 메시지를 물어보는(폴링) 방식이라 서버 쪽은 단순한 REST 로 충분하다.
// DB 가 원격(왕복 100ms+)이라 요청 하나가 보내는 SQL 수를 방 수와 무관하게 상수로 유지하는 것이 이 클래스의 원칙이다
// (MessengerQueryCountTest 가 상한을 지킨다).
@Service
@RequiredArgsConstructor
@Transactional
public class MessengerService {

    private static final int INITIAL_MESSAGES = 50;
    private static final int POLL_MESSAGES = 200;
    private static final Set<String> STAFF_ROLES = Set.of("ROLE_EMPLOYEE", "ROLE_ADMIN");
    // 이 시간 안에 채팅을 폴링한 사람을 온라인으로 본다 (버튼 배지 폴링 4초, 목록 폴링 5초)
    private static final Duration ONLINE_WINDOW = Duration.ofMinutes(2);
    // 접속 시각은 이 간격보다 자주 쓰지 않는다 (폴링마다 원격 DB 에 UPDATE 를 보내지 않도록)
    private static final Duration LAST_SEEN_WRITE_INTERVAL = Duration.ofSeconds(30);

    private final ChatRoomRepository roomRepository;
    private final ChatRoomMemberRepository memberRepository;
    private final ChatMessageRepository messageRepository;
    private final UserRepository userRepository;

    // 내 방 목록: 전체 방이 맨 위, 나머지는 마지막 메시지가 최근인 순. 전체 방에는 처음 볼 때 자동으로 참여한다.
    // 쿼리: 방 목록 한 번(방·상대·마지막 메시지·안 읽은 수를 함께) + 30초에 한 번 접속 시각 갱신. 방 수와 무관.
    public List<ChatRoomSummary> listRooms(Long userId) {
        touchLastSeen(userId);
        List<RoomRow> rows = new ArrayList<>(memberRepository.findRoomRows(userId));
        if (rows.stream().noneMatch(row -> row.room().getType() == ChatRoomType.COMPANY)) {
            ChatRoomMember joined = joinCompanyRoom(userId);
            rows.add(new RoomRow(joined.getRoom(), null, null, 0L, 0L));
        }
        List<ChatRoomSummary> rooms = rows.stream().map(MessengerService::summarize).collect(Collectors.toCollection(ArrayList::new));
        rooms.sort(Comparator
                .comparing((ChatRoomSummary r) -> r.type() != ChatRoomType.COMPANY)
                .thenComparing(r -> r.lastMessageAt() == null, Comparator.naturalOrder())
                .thenComparing(ChatRoomSummary::lastMessageAt, Comparator.nullsLast(Comparator.reverseOrder())));
        return rooms;
    }

    // 1:1 방을 찾거나 만든다. 상대는 직원·관리자여야 한다.
    public ChatRoomSummary openDirectRoom(Long userId, Long otherUserId) {
        if (otherUserId == null || otherUserId.equals(userId)) {
            throw new IllegalArgumentException("자기 자신과는 대화할 수 없습니다.");
        }
        User other = findUser(otherUserId);
        if (!isStaff(other)) {
            throw new IllegalArgumentException("직원·관리자와만 대화할 수 있습니다.");
        }
        String key = ChatRoom.directKeyOf(userId, otherUserId);
        ChatRoom room = roomRepository.findByDirectKey(key).orElseGet(() -> {
            // 두 사람이 동시에 서로를 골라도 INSERT IGNORE 라 한 방만 생기고, 둘 다 그 방을 읽는다
            roomRepository.insertDirectIgnore(key);
            ChatRoom created = roomRepository.findByDirectKey(key).orElseThrow(() -> new IllegalStateException("대화방을 만들지 못했습니다."));
            memberRepository.insertIgnore(created.getId(), userId, null);
            memberRepository.insertIgnore(created.getId(), otherUserId, null);
            return created;
        });
        // 방은 있는데 내 참여 기록만 없는 경우(예: 계정이 지워졌다 같은 id 로 복구된 경우)에도 방을 또 만들지 않고 참여만 다시 잡는다
        RoomRow row = memberRepository.findRoomRow(userId, room.getId()).orElseGet(() -> {
            memberRepository.insertIgnore(room.getId(), userId, null);
            return new RoomRow(room, other, null, 0L, 0L);
        });
        return summarize(row);
    }

    // 대화를 시작할 수 있는 상대: 나를 뺀 활성 직원·관리자, 이름순. 쿼리 한 번의 프로젝션.
    @Transactional(readOnly = true)
    public List<ChatUserResponse> listChatUsers(Long userId) {
        LocalDateTime onlineSince = LocalDateTime.now().minus(ONLINE_WINDOW);
        return userRepository.findChatUsers(STAFF_ROLES, UserStatus.ACTIVE, userId).stream()
                .map(row -> new ChatUserResponse(row.id(), row.fullName(), row.department(),
                        row.lastSeenAt() != null && row.lastSeenAt().isAfter(onlineSince), row.lastSeenOrLogin()))
                .toList();
    }

    // 방의 메시지. afterId 가 없으면 최근 50개(오래된 순), 있으면 그 뒤에 온 것만. 읽은 위치를 함께 갱신한다.
    // 쿼리: 참여 확인(1) + 메시지(1) + 읽은 위치가 바뀌었을 때만 UPDATE(1).
    public List<ChatMessageResponse> listMessages(Long roomId, Long userId, Long afterId) {
        ChatRoomMember membership = requireMembership(roomId, userId);
        List<ChatMessage> messages;
        if (afterId == null) {
            messages = new ArrayList<>(messageRepository.findLatest(roomId, PageRequest.of(0, INITIAL_MESSAGES)));
            messages.sort(Comparator.comparing(ChatMessage::getId));
        } else {
            messages = messageRepository.findAfter(roomId, afterId, PageRequest.of(0, POLL_MESSAGES));
        }
        if (!messages.isEmpty()) {
            membership.markReadUpTo(messages.get(messages.size() - 1).getId());
        } else if (afterId != null) {
            // 새 메시지가 없어도 "여기까지 봤다"는 위치는 유지된다
            membership.markReadUpTo(afterId);
        }
        return messages.stream().map(message -> ChatMessageResponse.from(message, userId)).toList();
    }

    public ChatMessageResponse send(Long roomId, Long userId, boolean admin, String content) {
        ChatRoomMember membership = requireMembership(roomId, userId);
        // 전체 방은 공지용이라 관리자만 글을 쓴다. 직원은 읽기만 한다 (화면도 입력창을 감추지만 서버가 최종 확인)
        if (membership.getRoom().getType() == ChatRoomType.COMPANY && !admin) {
            throw new AccessDeniedException("전체 방에는 관리자만 글을 쓸 수 있습니다.");
        }
        // 참여 기록에 사용자가 함께 실려 오므로 보낸 사람을 다시 읽지 않는다
        ChatMessage message = messageRepository.save(new ChatMessage(membership.getRoom(), membership.getUser(), content.strip()));
        membership.markReadUpTo(message.getId());
        return ChatMessageResponse.from(message, userId);
    }

    // 공지사항이 게시되면 전체 방에 알림 메시지를 올린다. 작성자 본인은 읽은 것으로 두고, 다른 직원에게는
    // 안 읽은 메시지로 잡혀 채팅 버튼 배지가 뜬다. PostService 가 같은 트랜잭션 안에서 이벤트를 발행한다.
    @EventListener
    public void announceNotice(NoticePublishedEvent event) {
        ChatRoom company = companyRoom();
        ChatRoomMember membership = memberRepository.findMembership(company.getId(), event.authorId())
                .orElseGet(() -> joinCompanyRoom(event.authorId()));
        ChatMessage message = messageRepository.save(
                ChatMessage.notice(company, membership.getUser(), event.postId(), event.title(), event.summary()));
        membership.markReadUpTo(message.getId());
    }

    // 공지 제목·요약이 수정되면 알림 카드도 같은 내용으로 맞춘다
    @EventListener
    public void updateNotice(NoticeUpdatedEvent event) {
        messageRepository.findAllByNoticePostId(event.postId()).forEach(message -> message.updateNotice(event.title(), event.summary()));
    }

    // 공지가 삭제되면 그 공지의 알림 메시지도 채팅방에서 지운다. 아직 안 읽은 사람의 안 읽은 수도 그만큼 줄어든다.
    @EventListener
    public void retractNotice(NoticeDeletedEvent event) {
        messageRepository.deleteAll(messageRepository.findAllByNoticePostId(event.postId()));
    }

    // 안 읽은 메시지 수(채팅 버튼의 두 배지: 일반 메시지/공지 알림). 닫힌 채팅창도 이걸 주기적으로 부르므로 접속 시각 갱신도 겸한다.
    // 쿼리: 집계(1) + 30초에 한 번 접속 시각 갱신.
    public UnreadCounts unreadCounts(Long userId) {
        touchLastSeen(userId);
        return messageRepository.countUnread(userId);
    }

    // 접속 시각 갱신. 폴링(3~5초)마다 원격 DB 에 UPDATE 왕복을 보내지 않도록 서버 메모리에서 먼저 거른다:
    // 이 인스턴스가 최근 LAST_SEEN_WRITE_INTERVAL 안에 갱신했으면 건너뛴다(온라인 판정 창 2분 안에 넉넉히 든다).
    // DB 쪽 조건(lastSeenAt < staleBefore)은 서버가 여러 대일 때의 이중 안전장치다.
    private final Map<Long, LocalDateTime> lastTouched = new ConcurrentHashMap<>();

    private void touchLastSeen(Long userId) {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime staleBefore = now.minus(LAST_SEEN_WRITE_INTERVAL);
        LocalDateTime previous = lastTouched.get(userId);
        if (previous != null && previous.isAfter(staleBefore)) return;
        lastTouched.put(userId, now);
        userRepository.touchLastSeen(userId, now, staleBefore);
    }

    private static boolean isOnline(User user) {
        LocalDateTime seen = user.getLastSeenAt();
        return seen != null && seen.isAfter(LocalDateTime.now().minus(ONLINE_WINDOW));
    }

    private ChatRoom companyRoom() {
        return roomRepository.findFirstByType(ChatRoomType.COMPANY)
                .orElseThrow(() -> new IllegalStateException("전체 대화방이 없습니다."));
    }

    // 전체 방에 참여시킨다. 새로 들어온 사람에게 지난 대화가 전부 "안 읽음"으로 쌓이지 않게 현재 위치까지 읽은 것으로 둔다.
    // 같은 사람의 첫 요청이 겹쳐 와도(미리 받기 + 패널 열기, 두 탭 등) INSERT IGNORE 라 한 번만 참여된다.
    private ChatRoomMember joinCompanyRoom(Long userId) {
        ChatRoom company = companyRoom();
        Long lastMessageId = messageRepository.findFirstByRoomIdOrderByIdDesc(company.getId()).map(ChatMessage::getId).orElse(null);
        memberRepository.insertIgnore(company.getId(), userId, lastMessageId);
        return memberRepository.findMembership(company.getId(), userId)
                .orElseThrow(() -> new IllegalStateException("전체 대화방에 참여하지 못했습니다."));
    }

    // 참여 기록(방 정보 포함)을 한 번에 읽는다. 전체 방은 아직 참여 전이면 자동 참여, 그 밖의 방은 참여자만 볼 수 있다.
    private ChatRoomMember requireMembership(Long roomId, Long userId) {
        Optional<ChatRoomMember> membership = memberRepository.findMembership(roomId, userId);
        if (membership.isPresent()) return membership.get();
        ChatRoom room = roomRepository.findById(roomId).orElseThrow(() -> new EntityNotFoundException("대화방을 찾을 수 없습니다."));
        if (room.getType() == ChatRoomType.COMPANY) return joinCompanyRoom(userId);
        throw new AccessDeniedException("참여하지 않은 대화방입니다.");
    }

    private static ChatRoomSummary summarize(RoomRow row) {
        ChatRoom room = row.room();
        User other = row.other();
        ChatMessage last = row.last();
        boolean direct = room.getType() == ChatRoomType.DIRECT;
        return new ChatRoomSummary(
                room.getId(), room.getType(),
                direct ? (other != null ? other.getFullName() : "(탈퇴한 사용자)") : room.getName(),
                other != null ? other.getId() : null,
                other != null && isOnline(other),
                other != null ? other.lastSeenOrLogin() : null,
                last != null ? last.getContent() : null,
                last != null ? last.getSenderName() : null,
                last != null ? last.getCreatedAt() : null,
                row.unreadCount() == null ? 0L : row.unreadCount(),
                row.unreadNoticeCount() == null ? 0L : row.unreadNoticeCount());
    }

    private boolean isStaff(User user) {
        return user.getUserRoles().stream().anyMatch(userRole -> STAFF_ROLES.contains(userRole.getRole().getRoleName()));
    }

    private User findUser(Long userId) {
        return userRepository.findById(userId).orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
    }
}
