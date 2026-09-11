package com.company.cms.domain.messenger.service;

import com.company.cms.domain.messenger.dto.ChatMessageResponse;
import com.company.cms.domain.messenger.dto.ChatRoomSummary;
import com.company.cms.domain.messenger.dto.ChatUserResponse;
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
import java.util.Optional;
import java.util.Set;

// 사내 채팅. 직원·관리자만 쓴다(컨트롤러 경로 /api/intranet/** 이 막아 준다).
// 실시간 전송 대신 화면이 몇 초마다 새 메시지를 물어보는(폴링) 방식이라 서버 쪽은 단순한 REST 로 충분하다.
@Service
@RequiredArgsConstructor
@Transactional
public class MessengerService {

    private static final int INITIAL_MESSAGES = 50;
    private static final int POLL_MESSAGES = 200;
    private static final Set<String> STAFF_ROLES = Set.of("ROLE_EMPLOYEE", "ROLE_ADMIN");

    private final ChatRoomRepository roomRepository;
    private final ChatRoomMemberRepository memberRepository;
    private final ChatMessageRepository messageRepository;
    private final UserRepository userRepository;

    // 내 방 목록: 전체 방이 맨 위, 나머지는 마지막 메시지가 최근인 순. 전체 방에는 처음 볼 때 자동으로 참여한다.
    public List<ChatRoomSummary> listRooms(Long userId) {
        touchLastSeen(userId);
        joinCompanyRoom(userId);
        List<ChatRoomSummary> rooms = new ArrayList<>();
        for (ChatRoomMember membership : memberRepository.findAllByUserId(userId)) {
            rooms.add(summarize(membership, userId));
        }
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
        User me = findUser(userId);
        User other = findUser(otherUserId);
        if (!isStaff(other)) {
            throw new IllegalArgumentException("직원·관리자와만 대화할 수 있습니다.");
        }
        String key = ChatRoom.directKeyOf(userId, otherUserId);
        ChatRoom room = roomRepository.findByDirectKey(key).orElseGet(() -> {
            ChatRoom created = roomRepository.save(ChatRoom.direct(userId, otherUserId));
            memberRepository.save(new ChatRoomMember(created, me));
            memberRepository.save(new ChatRoomMember(created, other));
            return created;
        });
        ChatRoomMember membership = memberRepository.findById(new ChatRoomMemberId(room.getId(), userId))
                .orElseThrow(() -> new IllegalStateException("방 참여 정보가 없습니다."));
        return summarize(membership, userId);
    }

    // 대화를 시작할 수 있는 상대: 나를 뺀 활성 직원·관리자, 이름순
    @Transactional(readOnly = true)
    public List<ChatUserResponse> listChatUsers(Long userId) {
        return userRepository.findAllWithRoles().stream()
                .filter(user -> !user.getId().equals(userId))
                .filter(user -> user.getStatus() == UserStatus.ACTIVE)
                .filter(this::isStaff)
                .sorted(Comparator.comparing(User::getFullName))
                .map(user -> new ChatUserResponse(user.getId(), user.getFullName(), user.getDepartment(), isOnline(user), user.lastSeenOrLogin()))
                .toList();
    }

    // 방의 메시지. afterId 가 없으면 최근 50개(오래된 순), 있으면 그 뒤에 온 것만. 읽은 위치를 함께 갱신한다.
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

    public ChatMessageResponse send(Long roomId, Long userId, String content) {
        ChatRoomMember membership = requireMembership(roomId, userId);
        ChatMessage message = messageRepository.save(new ChatMessage(membership.getRoom(), findUser(userId), content.strip()));
        membership.markReadUpTo(message.getId());
        return ChatMessageResponse.from(message, userId);
    }

    // 공지사항이 게시되면 전체 방에 알림 메시지를 올린다. 작성자 본인은 읽은 것으로 두고, 다른 직원에게는
    // 안 읽은 메시지로 잡혀 채팅 버튼 배지가 뜬다. PostService 가 같은 트랜잭션 안에서 이벤트를 발행한다.
    @EventListener
    public void announceNotice(NoticePublishedEvent event) {
        ChatRoom company = roomRepository.findFirstByType(ChatRoomType.COMPANY)
                .orElseThrow(() -> new IllegalStateException("전체 대화방이 없습니다."));
        User author = findUser(event.authorId());
        joinCompanyRoom(event.authorId());
        ChatMessage message = messageRepository.save(ChatMessage.notice(company, author, event.postId(), event.title(), event.summary()));
        memberRepository.findById(new ChatRoomMemberId(company.getId(), event.authorId()))
                .ifPresent(membership -> membership.markReadUpTo(message.getId()));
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

    // 안 읽은 메시지 총합(채팅 버튼 배지). 닫힌 채팅창도 이걸 주기적으로 부르므로 접속 시각 갱신도 겸한다.
    public long unreadTotal(Long userId) {
        touchLastSeen(userId);
        return memberRepository.findAllByUserId(userId).stream().mapToLong(this::unreadOf).sum();
    }

    // 이 시간 안에 채팅을 폴링한 사람을 온라인으로 본다 (버튼 배지 폴링 15초, 목록 폴링 5초)
    private static final Duration ONLINE_WINDOW = Duration.ofMinutes(2);

    private void touchLastSeen(Long userId) {
        userRepository.touchLastSeen(userId, LocalDateTime.now());
    }

    private static boolean isOnline(User user) {
        LocalDateTime seen = user.getLastSeenAt();
        return seen != null && seen.isAfter(LocalDateTime.now().minus(ONLINE_WINDOW));
    }

    private void joinCompanyRoom(Long userId) {
        ChatRoom company = roomRepository.findFirstByType(ChatRoomType.COMPANY)
                .orElseThrow(() -> new IllegalStateException("전체 대화방이 없습니다."));
        ChatRoomMemberId id = new ChatRoomMemberId(company.getId(), userId);
        if (memberRepository.findById(id).isEmpty()) {
            ChatRoomMember member = new ChatRoomMember(company, findUser(userId));
            // 새로 들어온 사람에게 지난 대화가 전부 "안 읽음"으로 쌓이지 않게 현재 위치까지 읽은 것으로 둔다
            messageRepository.findFirstByRoomIdOrderByIdDesc(company.getId()).ifPresent(last -> member.markReadUpTo(last.getId()));
            memberRepository.save(member);
        }
    }

    private ChatRoomMember requireMembership(Long roomId, Long userId) {
        ChatRoom room = roomRepository.findById(roomId).orElseThrow(() -> new EntityNotFoundException("대화방을 찾을 수 없습니다."));
        if (room.getType() == ChatRoomType.COMPANY) joinCompanyRoom(userId);
        return memberRepository.findById(new ChatRoomMemberId(roomId, userId))
                .orElseThrow(() -> new AccessDeniedException("참여하지 않은 대화방입니다."));
    }

    private ChatRoomSummary summarize(ChatRoomMember membership, Long userId) {
        ChatRoom room = membership.getRoom();
        String name = room.getName();
        Long otherUserId = null;
        boolean otherOnline = false;
        LocalDateTime otherLastSeenAt = null;
        if (room.getType() == ChatRoomType.DIRECT) {
            Optional<User> other = memberRepository.findAllByRoomId(room.getId()).stream()
                    .map(ChatRoomMember::getUser)
                    .filter(user -> !user.getId().equals(userId))
                    .findFirst();
            name = other.map(User::getFullName).orElse("(탈퇴한 사용자)");
            otherUserId = other.map(User::getId).orElse(null);
            otherOnline = other.map(MessengerService::isOnline).orElse(false);
            otherLastSeenAt = other.map(User::lastSeenOrLogin).orElse(null);
        }
        Optional<ChatMessage> last = messageRepository.findFirstByRoomIdOrderByIdDesc(room.getId());
        return new ChatRoomSummary(
                room.getId(), room.getType(), name, otherUserId, otherOnline, otherLastSeenAt,
                last.map(ChatMessage::getContent).orElse(null),
                last.map(ChatMessage::getSenderName).orElse(null),
                last.map(ChatMessage::getCreatedAt).orElse(null),
                unreadOf(membership));
    }

    private long unreadOf(ChatRoomMember membership) {
        Long roomId = membership.getRoom().getId();
        Long lastRead = membership.getLastReadMessageId();
        return lastRead == null ? messageRepository.countByRoomId(roomId) : messageRepository.countByRoomIdAndIdGreaterThan(roomId, lastRead);
    }

    private boolean isStaff(User user) {
        return user.getUserRoles().stream().anyMatch(userRole -> STAFF_ROLES.contains(userRole.getRole().getRoleName()));
    }

    private User findUser(Long userId) {
        return userRepository.findById(userId).orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
    }
}
