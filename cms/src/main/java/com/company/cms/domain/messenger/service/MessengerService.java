package com.company.cms.domain.messenger.service;

import com.company.cms.common.storage.AttachmentPolicy;
import com.company.cms.common.storage.FileStorageService;
import com.company.cms.domain.messenger.dto.ChatAttachmentDownload;
import com.company.cms.domain.messenger.dto.ChatMessageResponse;
import com.company.cms.domain.messenger.dto.ReadMark;
import com.company.cms.domain.messenger.dto.ChatRoomSummary;
import com.company.cms.domain.messenger.dto.ChatUserResponse;
import com.company.cms.domain.messenger.dto.MessageWindow;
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
import com.company.cms.domain.user.repository.UserRoleRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.company.cms.domain.messenger.event.BotRoomReadEvent;
import com.company.cms.domain.notification.event.LeaveNotificationsReadEvent;
import com.company.cms.domain.stream.event.IntranetStreamEvent;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.util.DigestUtils;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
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
    // 방 안 검색 결과 상한
    private static final int SEARCH_LIMIT = 50;
    private static final Set<String> STAFF_ROLES = Set.of("ROLE_EMPLOYEE", "ROLE_ADMIN");
    // 이 시간 안에 채팅을 폴링한 사람을 온라인으로 본다 (버튼 배지 폴링 4초, 목록 폴링 5초)
    private static final Duration ONLINE_WINDOW = Duration.ofMinutes(2);
    // 알림 봇 계정. DataInitializer 가 만들고, 휴가 신청·승인 같은 알림을 1:1 방으로 보낸다
    public static final String BOT_USERNAME = "starbot";
    public static final String BOT_NAME = "STAR Bot";
    // 봇 계정은 시작 때 정해져 바뀌지 않으므로 한 번만 읽어 둔다 (방 목록 폴링·전송·알림마다 쿼리를 더하지 않게)
    private volatile BotAccount cachedBot;
    // 접속 시각은 이 간격보다 자주 쓰지 않는다 (폴링마다 원격 DB 에 UPDATE 를 보내지 않도록)
    private static final Duration LAST_SEEN_WRITE_INTERVAL = Duration.ofSeconds(30);

    private final ChatRoomRepository roomRepository;
    private final ChatRoomMemberRepository memberRepository;
    private final ChatMessageRepository messageRepository;
    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final FileStorageService fileStorageService;
    private final ApplicationEventPublisher eventPublisher;

    private static final Logger log = LoggerFactory.getLogger(MessengerService.class);
    // 메시지 수정은 보낸 지 5분 안에만 (삭제는 제한 없음). 화면도 같은 기준으로 수정 메뉴를 감춘다
    public static final Duration EDIT_WINDOW = Duration.ofMinutes(5);

    // 내 방 목록: 공지 방이 맨 위, 그다음 STAR Bot 방, 그다음 고정한 방(고정한 순서), 나머지는 마지막 메시지가 최근인 순.
    // 공지 방과 STAR Bot 방은 처음 볼 때 자동으로 만들어져 늘 보인다.
    // 쿼리: 방 목록 한 번(방·상대·마지막 메시지·안 읽은 수를 함께) + 30초에 한 번 접속 시각 갱신. 방 수와 무관.
    public List<ChatRoomSummary> listRooms(Long userId) {
        touchLastSeen(userId);
        List<RoomRow> rows = new ArrayList<>(memberRepository.findRoomRows(userId));
        if (rows.stream().noneMatch(row -> row.room().getType() == ChatRoomType.COMPANY)) {
            ChatRoomMember joined = joinCompanyRoom(userId);
            rows.add(new RoomRow(joined.getRoom(), null, null, 0L, 0L, null));
        }
        Long botId = botId();
        if (botId != null && !botId.equals(userId) && rows.stream().noneMatch(row -> isBot(row.other()))) {
            // 처음 한 번만: 봇 방을 만들고 그 줄을 읽어 붙인다
            ChatRoom botRoom = ensureDirectRoom(botId, userId).room();
            rows.add(memberRepository.findRoomRow(userId, botRoom.getId()).orElseGet(() ->
                    new RoomRow(botRoom, userRepository.findById(botId).orElse(null), null, 0L, 0L, null)));
        }
        rows.sort(Comparator
                .comparing((RoomRow r) -> r.room().getType() != ChatRoomType.COMPANY)
                .thenComparing(r -> !isBot(r.other()))
                .thenComparing(r -> r.pinnedAt() == null, Comparator.naturalOrder())
                .thenComparing(RoomRow::pinnedAt, Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparing(r -> r.last() == null, Comparator.naturalOrder())
                .thenComparing(r -> r.last() == null ? null : r.last().getCreatedAt(), Comparator.nullsLast(Comparator.reverseOrder())));
        return rows.stream().map(MessengerService::summarize).toList();
    }

    // 대화방 상단 고정 켜기/끄기. 전체 방은 늘 맨 위라 고정 대상이 아니다.
    public void setPinned(Long roomId, Long userId, boolean pinned) {
        ChatRoomMember membership = requireMembership(roomId, userId);
        if (membership.getRoom().getType() == ChatRoomType.COMPANY) {
            throw new IllegalArgumentException("공지 방은 항상 맨 위에 있어 고정할 수 없습니다.");
        }
        if (isBotRoom(membership.getRoom())) {
            throw new IllegalArgumentException("STAR Bot 방은 항상 공지 아래에 있어 고정할 수 없습니다.");
        }
        if (membership.isPinned() == pinned) return;
        membership.setPinned(pinned);
        // 같은 사람의 다른 탭 목록 순서를 맞춘다 (목록 수준 변화라 방 번호 없이)
        eventPublisher.publishEvent(IntranetStreamEvent.chat(List.of(userId), null));
    }

    // 1:1 방을 찾거나 만든다. 상대는 직원·관리자여야 한다.
    public ChatRoomSummary openDirectRoom(Long userId, Long otherUserId) {
        if (otherUserId == null || otherUserId.equals(userId)) {
            throw new IllegalArgumentException("자기 자신과는 대화할 수 없습니다.");
        }
        // 상대의 역할만 확인한다 (사용자 행과 역할 컬렉션을 읽지 않고 exists 쿼리 하나)
        if (!userRoleRepository.existsByUser_IdAndRole_RoleNameIn(otherUserId, STAFF_ROLES)) {
            throw new IllegalArgumentException("직원·관리자와만 대화할 수 있습니다.");
        }
        DirectRoom direct = ensureDirectRoom(userId, otherUserId);
        ChatRoom room = direct.room();
        // 새로 만든 방일 때만 두 사람 목록에 알린다 (이미 있던 방을 열 때는 바뀐 것이 없다)
        if (direct.created()) {
            eventPublisher.publishEvent(IntranetStreamEvent.chat(List.of(userId, otherUserId), room.getId()));
        }
        // 방은 있는데 내 참여 기록만 없는 경우(예: 계정이 지워졌다 같은 id 로 복구된 경우)에도 방을 또 만들지 않고 참여만 다시 잡는다
        RoomRow row = memberRepository.findRoomRow(userId, room.getId()).orElseGet(() -> {
            memberRepository.insertIgnore(room.getId(), userId, null);
            return new RoomRow(room, findUser(otherUserId), null, 0L, 0L, null);
        });
        return summarize(row);
    }

    // 찾은 1:1 방과, 이번 요청이 그 방을 새로 만들었는지
    private record DirectRoom(ChatRoom room, boolean created) {
    }

    // 두 사람의 1:1 방을 찾거나 만든다 (둘 다 참여자로)
    private DirectRoom ensureDirectRoom(Long userId, Long otherUserId) {
        String key = ChatRoom.directKeyOf(userId, otherUserId);
        Optional<ChatRoom> existing = roomRepository.findByDirectKey(key);
        if (existing.isPresent()) return new DirectRoom(existing.get(), false);
        // 두 사람이 동시에 서로를 골라도 INSERT IGNORE 라 한 방만 생기고, 둘 다 그 방을 읽는다.
        // 실제로 행을 넣은 요청만 "새로 만든 방"으로 본다 (겹친 쪽은 0행)
        boolean created = roomRepository.insertDirectIgnore(key) == 1;
        ChatRoom room = roomRepository.findByDirectKey(key).orElseThrow(() -> new IllegalStateException("대화방을 만들지 못했습니다."));
        memberRepository.insertIgnore(room.getId(), userId, null);
        memberRepository.insertIgnore(room.getId(), otherUserId, null);
        return new DirectRoom(room, created);
    }

    // 방에 변화가 생겼음을 참여자에게 알린다. 공지 방은 직원 전원이 참여하므로 참여자를 읽지 않고
    // 연결된 전원에게, 한꺼번에 몰리지 않도록 흩어 재조회하라는 표시와 함께 보낸다 (그 밖의 방은 참여자 조회 한 번)
    private void publishRoomChanged(ChatRoom room) {
        if (room.getType() == ChatRoomType.COMPANY) {
            eventPublisher.publishEvent(IntranetStreamEvent.chatToAllStaff(room.getId()));
        } else if (!room.directParticipantIds().isEmpty()) {
            // 1:1 방의 참여자는 방 키에 있으므로 참여자 표를 읽지 않는다 (보내기는 가장 자주 도는 쓰기 경로)
            eventPublisher.publishEvent(IntranetStreamEvent.chat(room.directParticipantIds(), room.getId()));
        } else {
            eventPublisher.publishEvent(IntranetStreamEvent.chat(memberRepository.findUserIdsByRoomId(room.getId()), room.getId()));
        }
    }

    // STAR Bot 이 사용자에게 알림을 보낸다. 봇과의 1:1 방을 (없으면 만들어) 쓰고, 봇 쪽은 읽은 것으로 둔다.
    // 봇 계정이 없으면(초기화 전) 조용히 건너뛴다 — 알림은 부가 기능이라 본 작업을 막지 않는다.
    // 봇 계정은 기억해 둔 id·이름을 쓰고(조회 없음), 방 참여자는 ensureDirectRoom 이 만들 때 넣으므로 다시 넣지 않는다
    @Transactional
    public void sendBotMessage(Long userId, String content) {
        BotAccount bot = botAccount();
        if (bot == null || bot.id().equals(userId)) return;
        ChatRoom room = ensureDirectRoom(bot.id(), userId).room();
        ChatMessage message = messageRepository.save(new ChatMessage(room, userRepository.getReferenceById(bot.id()), bot.fullName(), content));
        memberRepository.findMembership(room.getId(), bot.id()).ifPresent(m -> m.markReadUpTo(message.getId()));
        // 봇은 연결하지 않으므로 받는 사람에게만
        eventPublisher.publishEvent(IntranetStreamEvent.chat(List.of(userId), room.getId()));
    }

    // 봇 계정의 id 와 표시 이름. 시작 때 정해져 바뀌지 않으므로 한 번만 읽어 둔다
    private record BotAccount(Long id, String fullName) {
    }

    private BotAccount botAccount() {
        BotAccount bot = cachedBot;
        if (bot == null) {
            bot = userRepository.findByUsername(BOT_USERNAME).map(u -> new BotAccount(u.getId(), u.getFullName())).orElse(null);
            cachedBot = bot;
        }
        return bot;
    }

    // 봇 계정 id (없으면 null)
    private Long botId() {
        BotAccount bot = botAccount();
        return bot == null ? null : bot.id();
    }

    private static boolean isBot(User user) {
        return user != null && BOT_USERNAME.equals(user.getUsername());
    }

    // 봇과의 1:1 방인지 (방 키의 두 참여자에 봇이 있으면)
    private boolean isBotRoom(ChatRoom room) {
        Long botId = botId();
        return botId != null && room.directParticipantIds().contains(botId);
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

    // beforeId 앞의 오래된 메시지 50개(오래된 순). 이전 대화를 더 볼 때 쓰며, 읽은 위치는 건드리지 않는다
    // (이미 읽은 과거를 보는 것이므로). 쿼리: 참여 확인(1) + 메시지(1)
    @Transactional(readOnly = true)
    public List<ChatMessageResponse> listOlderMessages(Long roomId, Long userId, Long beforeId) {
        requireMembership(roomId, userId);
        List<ChatMessage> messages = new ArrayList<>(messageRepository.findBefore(roomId, beforeId, PageRequest.of(0, INITIAL_MESSAGES)));
        messages.sort(Comparator.comparing(ChatMessage::getId));
        return withReadReceipts(messages, roomId, userId);
    }

    // 각 메시지를 아직 읽지 않은 다른 참여자 수를 붙인다. 참여자 읽은 위치는 방마다 한 문장으로 읽는다
    private List<ChatMessageResponse> withReadReceipts(List<ChatMessage> messages, Long roomId, Long viewerId) {
        if (messages.isEmpty()) return List.of();
        List<ReadMark> marks = memberRepository.findReadMarks(roomId);
        return messages.stream().map(message -> ChatMessageResponse.from(message, viewerId, unreadBy(message, marks))).toList();
    }

    private static int unreadBy(ChatMessage message, List<ReadMark> marks) {
        Long senderId = message.senderIdOrNull();
        int count = 0;
        for (ReadMark mark : marks) {
            if (mark.userId().equals(senderId)) continue;
            if (mark.hasNotRead(message.getId())) count++;
        }
        return count;
    }

    // 방 안 검색. 단어가 든 메시지를 최신 순으로 최대 SEARCH_LIMIT 건. 삭제된 것과 공지 카드는 빠진다.
    // 전문 인덱스(ngram, 2글자 단위)로 찾고, 한 글자짜리 단어가 섞여 있으면 인덱스로는 못 찾으므로 예전의 LIKE 로 되돌아간다
    @Transactional(readOnly = true)
    public List<ChatMessageResponse> search(Long roomId, Long userId, String query) {
        requireMembership(roomId, userId);
        String q = query == null ? "" : query.strip();
        if (q.isEmpty()) return List.of();
        String booleanQuery = fulltextQuery(q);
        List<ChatMessage> found;
        if (booleanQuery != null) {
            found = messageRepository.searchFulltext(roomId, booleanQuery, SEARCH_LIMIT);
        } else {
            String pattern = q.replace("!", "!!").replace("%", "!%").replace("_", "!_");
            found = messageRepository.search(roomId, pattern, PageRequest.of(0, SEARCH_LIMIT));
        }
        return found.stream()
                .map(message -> ChatMessageResponse.from(message, userId))
                .toList();
    }

    // 공백으로 나눈 단어마다 +"단어" (모두 들어 있어야 하고, 단어 안의 글자는 붙어 있어야 한다).
    // 한글·숫자로만 된 두 글자 이상 단어일 때만 전문 인덱스를 쓴다. 그 밖(한 글자, 영문 등)은 null → LIKE.
    //  - 한 글자는 ngram 최소 길이(2) 미만이라 인덱스에 없다.
    //  - 영문은 InnoDB 기본 불용어(a, i, in, on …)를 "포함하는" 2글자 조각을 ngram 파서가 색인에서 빼 버려
    //    (main → "ai" 가 a 를 포함) 구절 검색이 자주 빗나간다. 채팅은 거의 한글이라 한글만 인덱스로 찾는다
    public static String fulltextQuery(String query) {
        StringBuilder sb = new StringBuilder();
        for (String word : query.split("\\s+")) {
            if (word.isEmpty()) continue;
            if (!word.matches("[\\p{IsHangul}0-9]{2,}")) return null;
            if (sb.length() > 0) sb.append(' ');
            sb.append('+').append('"').append(word).append('"');
        }
        return sb.length() == 0 ? null : sb.toString();
    }

    // 방의 메시지. afterId 가 없으면 최근 50개(오래된 순), 있으면 그 뒤에 온 것만. 읽은 위치를 함께 갱신한다.
    // 쿼리: 참여 확인(1) + 메시지(1) + 읽은 위치가 바뀌었을 때만 UPDATE(1).
    // STAR Bot 방에서 읽은 위치가 앞으로 움직였을 때만 알림 카드의 휴가 알림 읽음 UPDATE(1) 가 붙는다 (폴링에 새 메시지가 없으면 붙지 않는다).
    // 함께 돌려주는 ETag 는 창 안 메시지의 (id, updatedAt) 요약이라 새 메시지·수정·삭제·공지 갱신 어느 것이든 값이 바뀐다.
    public MessageWindow listMessages(Long roomId, Long userId, Long afterId) {
        ChatRoomMember membership = requireMembership(roomId, userId);
        Long readBefore = membership.getLastReadMessageId();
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
        // 읽음 표시: 참여자들의 읽은 위치를 한 문장으로 읽는다. 내 읽은 위치는 방금 옮겼으므로 그 값으로 바꿔 넣는다
        // (아직 flush 전이라 조회 결과에는 옛 값이 실려 있을 수 있다). ETag 에도 넣어, 상대가 읽으면 창이 다시 내려간다
        List<ReadMark> marks = messages.isEmpty() ? List.of() : memberRepository.findReadMarks(roomId).stream()
                .map(mark -> mark.userId().equals(userId) ? new ReadMark(userId, membership.getLastReadMessageId()) : mark)
                .toList();
        MessageWindow window = new MessageWindow(
                messages.stream().map(message -> ChatMessageResponse.from(message, userId, unreadBy(message, marks))).toList(),
                etagOf(messages, userId, marks));
        // 응답을 다 만든 뒤에 알린다 (리스너의 UPDATE 가 지연 로딩 중인 메시지에 영향을 주지 않게).
        // 읽은 위치가 실제로 움직였을 때만: 무조건 보내면 "신호 → 재조회 → 읽음 갱신 → 신호"가 되풀이된다
        if (!Objects.equals(readBefore, membership.getLastReadMessageId())) {
            // 같은 사람의 다른 탭 배지와, 보낸 사람 화면의 읽음 표시를 맞춘다 (방 참여자 전원에게)
            eventPublisher.publishEvent(IntranetStreamEvent.chat(marks.stream().map(ReadMark::userId).toList(), roomId));
            if (isBotRoom(membership.getRoom())) {
                eventPublisher.publishEvent(new BotRoomReadEvent(userId));
            }
        }
        return window;
    }

    private static String etagOf(List<ChatMessage> messages, Long viewerId, List<ReadMark> marks) {
        StringBuilder sb = new StringBuilder().append(viewerId).append(';');
        for (ChatMessage m : messages) {
            sb.append(m.getId()).append(':').append(m.getUpdatedAt()).append(';');
        }
        // 누가 어디까지 읽었는지가 바뀌면 읽음 표시가 달라지므로 ETag 도 달라져야 한다
        for (ReadMark mark : marks) {
            sb.append('r').append(mark.userId()).append(':').append(mark.lastReadMessageId()).append(';');
        }
        return DigestUtils.md5DigestAsHex(sb.toString().getBytes(StandardCharsets.UTF_8));
    }

    // 내가 보낸 메시지 고치기. 보낸 지 EDIT_WINDOW 안에만 된다. 상대 화면은 다음 폴링에서 따라온다 (창의 ETag 가 바뀌어 200 으로 새 창을 받는다).
    public ChatMessageResponse editMessage(Long messageId, Long userId, String content) {
        ChatMessage message = requireChangeable(messageId, userId, false);
        if (message.getCreatedAt().plus(EDIT_WINDOW).isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("보낸 지 " + EDIT_WINDOW.toMinutes() + "분이 지난 메시지는 고칠 수 없습니다.");
        }
        message.edit(content.strip());
        publishRoomChanged(message.getRoom());
        return ChatMessageResponse.from(message, userId);
    }

    // 메시지 삭제(소프트). 본인 메시지는 누구나, 관리자는 어느 방의 어떤 메시지든 지울 수 있다.
    // 행은 남기고 본문을 안내 문구로 바꾸며, 첨부 파일은 저장소에서 지운다.
    // 파일 삭제가 실패해도 메시지 삭제는 되돌리지 않는다 (고아 파일이 남는 쪽이 삭제가 안 되는 쪽보다 낫다).
    public ChatMessageResponse deleteMessage(Long messageId, Long userId, boolean admin) {
        ChatMessage message = requireChangeable(messageId, userId, admin);
        String storedUrl = message.getAttachmentStoredUrl();
        message.softDelete();
        // 관리자가 남의 방 메시지를 지우면 관리자는 참여자가 아니라 신호를 받지 않는다. 관리자 화면은 삭제 응답으로 이미 갱신된다
        publishRoomChanged(message.getRoom());
        if (storedUrl != null) {
            try {
                fileStorageService.delete(storedUrl);
            } catch (RuntimeException e) {
                log.warn("채팅 첨부 파일 삭제 실패: messageId={}, url={}", messageId, storedUrl, e);
            }
        }
        return ChatMessageResponse.from(message, userId);
    }

    // 수정은 보낸 사람 본인만, 삭제는 본인 또는 관리자(adminAllowed). 공지 알림 카드는 공지 글 쪽에서, 이미 삭제된 것은 다시 손댈 수 없다.
    private ChatMessage requireChangeable(Long messageId, Long userId, boolean adminAllowed) {
        ChatMessage message = messageRepository.findByIdForChange(messageId)
                .orElseThrow(() -> new EntityNotFoundException("메시지를 찾을 수 없습니다."));
        if (!adminAllowed && !userId.equals(message.senderIdOrNull())) {
            throw new AccessDeniedException("내가 보낸 메시지만 수정·삭제할 수 있습니다.");
        }
        if (message.getNoticePostId() != null) {
            throw new IllegalArgumentException("공지 알림은 공지 글에서 수정·삭제해주세요.");
        }
        if (message.isDeleted()) {
            throw new IllegalArgumentException("이미 삭제된 메시지입니다.");
        }
        return message;
    }

    public ChatMessageResponse send(Long roomId, Long userId, boolean admin, String content) {
        return send(roomId, userId, admin, content, null);
    }

    // replyToId 가 있으면 그 메시지에 대한 답장으로 보낸다. 원본은 같은 방의 살아 있는 메시지여야 한다
    public ChatMessageResponse send(Long roomId, Long userId, boolean admin, String content, Long replyToId) {
        ChatRoomMember membership = requireMembership(roomId, userId);
        // 전체(공지) 방은 관리자만 글을 쓴다. 직원은 읽기만 한다 (화면도 입력창을 감추지만 서버가 최종 확인)
        if (membership.getRoom().getType() == ChatRoomType.COMPANY && !admin) {
            throw new AccessDeniedException("공지 방에는 관리자만 글을 쓸 수 있습니다.");
        }
        if (isBotRoom(membership.getRoom())) {
            throw new AccessDeniedException("STAR Bot 알림 방에는 글을 쓸 수 없습니다.");
        }
        // 참여 기록에 사용자가 함께 실려 오므로 보낸 사람을 다시 읽지 않는다
        ChatMessage message = new ChatMessage(membership.getRoom(), membership.getUser(), content.strip());
        if (replyToId != null) {
            ChatMessage original = messageRepository.findById(replyToId)
                    .filter(m -> m.getRoom().getId().equals(roomId))
                    .orElseThrow(() -> new IllegalArgumentException("답장할 메시지를 찾을 수 없습니다."));
            if (original.isDeleted()) {
                throw new IllegalArgumentException("삭제된 메시지에는 답장할 수 없습니다.");
            }
            message.replyTo(original);
        }
        message = messageRepository.save(message);
        membership.markReadUpTo(message.getId());
        publishRoomChanged(membership.getRoom());
        return ChatMessageResponse.from(message, userId);
    }

    // 파일이 붙은 메시지. 글(content)은 없어도 된다. 게시글·문의 첨부와 같은 정책(20MB, 허용 확장자)·저장소를 쓴다.
    public ChatMessageResponse sendAttachment(Long roomId, Long userId, boolean admin, MultipartFile file, String content) {
        ChatRoomMember membership = requireMembership(roomId, userId);
        if (membership.getRoom().getType() == ChatRoomType.COMPANY && !admin) {
            throw new AccessDeniedException("공지 방에는 관리자만 글을 쓸 수 있습니다.");
        }
        if (isBotRoom(membership.getRoom())) {
            throw new AccessDeniedException("STAR Bot 알림 방에는 글을 쓸 수 없습니다.");
        }
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("보낼 파일을 선택해주세요.");
        }
        if (content != null && content.strip().length() > ChatMessage.MAX_LENGTH) {
            throw new IllegalArgumentException("메시지는 " + ChatMessage.MAX_LENGTH + "자 이내여야 합니다.");
        }
        AttachmentPolicy.validate(file);
        String filename = StringUtils.cleanPath(file.getOriginalFilename() == null ? "file" : file.getOriginalFilename());
        String storedUrl = fileStorageService.store(file);
        ChatMessage message = messageRepository.save(ChatMessage.withAttachment(
                membership.getRoom(), membership.getUser(), content, filename, storedUrl, file.getSize(),
                file.getContentType() == null ? "application/octet-stream" : file.getContentType()));
        membership.markReadUpTo(message.getId());
        publishRoomChanged(membership.getRoom());
        return ChatMessageResponse.from(message, userId);
    }

    // 파일 다운로드는 그 방의 참여자만. 전체 방은 직원이면 누구나(자동 참여).
    @Transactional(readOnly = true)
    public ChatAttachmentDownload downloadAttachment(Long messageId, Long userId) {
        ChatMessage message = messageRepository.findById(messageId)
                .orElseThrow(() -> new EntityNotFoundException("메시지를 찾을 수 없습니다."));
        if (!message.hasAttachment()) {
            throw new EntityNotFoundException("첨부파일이 없는 메시지입니다.");
        }
        requireMembership(message.getRoom().getId(), userId);
        return new ChatAttachmentDownload(
                fileStorageService.load(message.getAttachmentStoredUrl()),
                message.getAttachmentFilename(),
                message.getAttachmentContentType());
    }

    // 전체 공지가 게시되면 전체 방에 알림 메시지를 올린다. 작성자 본인은 읽은 것으로 두고, 다른 직원에게는
    // 안 읽은 메시지로 잡혀 채팅 버튼 배지가 뜬다. PostService 가 같은 트랜잭션 안에서 이벤트를 발행한다.
    @EventListener
    public void announceNotice(NoticePublishedEvent event) {
        // 팀 공지는 그 부서만 볼 수 있어 전체 방에 알리지 않는다 (다른 직원이 눌러도 열 수 없는 카드가 되지 않게)
        if (event.team() != null) return;
        ChatRoom company = companyRoom();
        ChatRoomMember membership = memberRepository.findMembership(company.getId(), event.authorId())
                .orElseGet(() -> joinCompanyRoom(event.authorId()));
        ChatMessage message = messageRepository.save(
                ChatMessage.notice(company, membership.getUser(), event.postId(), event.title(), event.summary()));
        membership.markReadUpTo(message.getId());
        eventPublisher.publishEvent(IntranetStreamEvent.chatToAllStaff(company.getId()));
    }

    // 공지 제목·요약이 수정되면 알림 카드도 같은 내용으로 맞춘다
    @EventListener
    public void updateNotice(NoticeUpdatedEvent event) {
        List<ChatMessage> messages = messageRepository.findAllByNoticePostId(event.postId());
        messages.forEach(message -> message.updateNotice(event.title(), event.summary()));
        publishNoticeRoomChanged(messages);
    }

    // 공지가 삭제되면 그 공지의 알림 메시지도 채팅방에서 지운다. 아직 안 읽은 사람의 안 읽은 수도 그만큼 줄어든다.
    @EventListener
    public void retractNotice(NoticeDeletedEvent event) {
        List<ChatMessage> messages = messageRepository.findAllByNoticePostId(event.postId());
        publishNoticeRoomChanged(messages);
        messageRepository.deleteAll(messages);
    }

    // 공지 알림 메시지가 있는 방(공지 방)을 연결된 직원 전원에게 알린다. 방 번호는 프록시에서 읽어 쿼리를 더하지 않는다
    private void publishNoticeRoomChanged(List<ChatMessage> messages) {
        if (messages.isEmpty()) return;
        eventPublisher.publishEvent(IntranetStreamEvent.chatToAllStaff(messages.get(0).getRoom().getId()));
    }

    // 알림 카드에서 휴가 알림을 다 읽으면 STAR Bot 방도 끝까지 읽은 것으로 맞춘다 (UPDATE 한 번, 이미 다 읽었으면 0행).
    // 여기서는 이벤트를 다시 내지 않아 채팅 ↔ 알림 사이에 되돌이 호출이 생기지 않는다.
    @EventListener
    public void onLeaveNotificationsRead(LeaveNotificationsReadEvent event) {
        Long botId = botId();
        if (botId == null || botId.equals(event.userId())) return;
        int moved = memberRepository.markRoomReadToEnd(ChatRoom.directKeyOf(botId, event.userId()), event.userId());
        // 다른 탭의 봇 방 배지를 맞춘다. 봇 방 번호를 따로 읽지 않도록 목록 수준 신호로 보낸다 (배지와 목록을 다시 읽는다)
        if (moved > 0) {
            eventPublisher.publishEvent(IntranetStreamEvent.chat(List.of(event.userId()), null));
        }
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

    // 인트라넷 스트림에 연결된 사람들의 접속 시각 (StreamPresenceUpdater 가 유지 신호 주기로 부른다).
    // 폴링과 같은 30초 제한을 거쳐 갱신이 필요한 사람만 모으고, 사람 수와 무관하게 UPDATE 한 번으로 쓴다
    public void touchLastSeenOfConnected(Collection<Long> userIds) {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime staleBefore = now.minus(LAST_SEEN_WRITE_INTERVAL);
        List<Long> due = userIds.stream()
                .filter(id -> {
                    LocalDateTime previous = lastTouched.get(id);
                    return previous == null || !previous.isAfter(staleBefore);
                })
                .toList();
        if (due.isEmpty()) return;
        due.forEach(id -> lastTouched.put(id, now));
        userRepository.touchLastSeenAll(due, now, staleBefore);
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
                direct ? (other != null ? other.getFullName() : "탈퇴한 사용자") : room.getName(),
                other != null ? other.getId() : null,
                other != null && isOnline(other),
                other != null ? other.lastSeenOrLogin() : null,
                last != null ? last.getContent() : null,
                last != null ? last.getSenderName() : null,
                last != null ? last.getCreatedAt() : null,
                row.unreadCount() == null ? 0L : row.unreadCount(),
                row.unreadNoticeCount() == null ? 0L : row.unreadNoticeCount(),
                row.pinnedAt() != null,
                isBot(other));
    }

    private User findUser(Long userId) {
        return userRepository.findById(userId).orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
    }
}
