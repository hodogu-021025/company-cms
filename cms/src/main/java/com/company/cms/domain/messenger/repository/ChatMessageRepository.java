package com.company.cms.domain.messenger.repository;

import com.company.cms.domain.messenger.dto.UnreadCounts;
import com.company.cms.domain.messenger.entity.ChatMessage;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

// DB 가 원격(왕복 100ms+)이라 조회는 쿼리 수를 상수로 유지하는 형태로 둔다.
public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {

    // 방의 최근 메시지(최신순). 처음 열 때 마지막 N개를 가져와 화면에서 뒤집어 보여준다
    @Query("SELECT m FROM ChatMessage m LEFT JOIN FETCH m.sender LEFT JOIN FETCH m.replyTo WHERE m.room.id = :roomId ORDER BY m.id DESC")
    List<ChatMessage> findLatest(@Param("roomId") Long roomId, Pageable pageable);

    // afterId 뒤에 온 메시지(오래된 순). 열어 둔 방을 주기적으로 갱신할 때
    @Query("SELECT m FROM ChatMessage m LEFT JOIN FETCH m.sender LEFT JOIN FETCH m.replyTo WHERE m.room.id = :roomId AND m.id > :afterId ORDER BY m.id ASC")
    List<ChatMessage> findAfter(@Param("roomId") Long roomId, @Param("afterId") Long afterId, Pageable pageable);

    // beforeId 앞의 오래된 메시지(최신 순). 방을 위로 올려 이전 대화를 더 볼 때
    @Query("SELECT m FROM ChatMessage m LEFT JOIN FETCH m.sender LEFT JOIN FETCH m.replyTo WHERE m.room.id = :roomId AND m.id < :beforeId ORDER BY m.id DESC")
    List<ChatMessage> findBefore(@Param("roomId") Long roomId, @Param("beforeId") Long beforeId, Pageable pageable);

    // 방 안 검색: 본문에 단어가 들어간 메시지(최신 순). 삭제된 것과 공지 알림 카드는 뺀다.
    // 패턴 문자(%, _, !)는 서비스가 ! 로 이스케이프해서 넘긴다
    @Query("SELECT m FROM ChatMessage m LEFT JOIN FETCH m.sender LEFT JOIN FETCH m.replyTo "
            + "WHERE m.room.id = :roomId AND m.deletedAt IS NULL AND m.noticePostId IS NULL "
            + "AND LOWER(m.content) LIKE LOWER(CONCAT('%', :pattern, '%')) ESCAPE '!' ORDER BY m.id DESC")
    List<ChatMessage> search(@Param("roomId") Long roomId, @Param("pattern") String pattern, Pageable pageable);

    // 방 안 검색(전문 인덱스 ft_chat_messages_content, V33). BOOLEAN MODE 검색식은 서비스가 만든다 (+"단어" 를 단어마다).
    // 보낸 사람·답장 대상은 여기서 함께 읽지 못하므로(네이티브 쿼리) 응답을 만들 때 배치(default_batch_fetch_size)로 읽힌다
    @Query(value = """
        SELECT m.* FROM chat_messages m
        WHERE m.room_id = :roomId AND m.deleted_at IS NULL AND m.notice_post_id IS NULL
          AND MATCH (m.content) AGAINST (:booleanQuery IN BOOLEAN MODE)
        ORDER BY m.message_id DESC
        LIMIT :limit
        """, nativeQuery = true)
    List<ChatMessage> searchFulltext(@Param("roomId") Long roomId, @Param("booleanQuery") String booleanQuery, @Param("limit") int limit);

    Optional<ChatMessage> findFirstByRoomIdOrderByIdDesc(Long roomId);

    // 수정·삭제용: 방(신호를 보낼 참여자 판단)·보낸 사람·답장 대상(응답에 실림)을 함께 읽어 뒤늦은 로딩을 막는다
    @Query("SELECT m FROM ChatMessage m JOIN FETCH m.room LEFT JOIN FETCH m.sender LEFT JOIN FETCH m.replyTo WHERE m.id = :id")
    Optional<ChatMessage> findByIdForChange(@Param("id") Long id);

    // 내가 참여한 모든 방의 안 읽은 메시지를 일반/공지로 나눠 센다 (채팅 버튼의 두 배지). 읽기 전에 삭제된 메시지는 빼고 센다. 방 목록 자체는
    // ChatRoomMemberRepository.findRoomRows 가 한 번에 만든다.
    @Query("""
        SELECT new com.company.cms.domain.messenger.dto.UnreadCounts(
            COALESCE(SUM(CASE WHEN m.noticePostId IS NULL THEN 1L ELSE 0L END), 0L),
            COALESCE(SUM(CASE WHEN m.noticePostId IS NOT NULL THEN 1L ELSE 0L END), 0L))
        FROM ChatMessage m, ChatRoomMember cm
        WHERE cm.id.roomId = m.room.id AND cm.id.userId = :userId
          AND (cm.lastReadMessageId IS NULL OR m.id > cm.lastReadMessageId)
          AND m.deletedAt IS NULL
        """)
    UnreadCounts countUnread(@Param("userId") Long userId);

    List<ChatMessage> findAllByNoticePostId(Long noticePostId);
}
