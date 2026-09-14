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
    @Query("SELECT m FROM ChatMessage m LEFT JOIN FETCH m.sender WHERE m.room.id = :roomId ORDER BY m.id DESC")
    List<ChatMessage> findLatest(@Param("roomId") Long roomId, Pageable pageable);

    // afterId 뒤에 온 메시지(오래된 순). 열어 둔 방을 주기적으로 갱신할 때
    @Query("SELECT m FROM ChatMessage m LEFT JOIN FETCH m.sender WHERE m.room.id = :roomId AND m.id > :afterId ORDER BY m.id ASC")
    List<ChatMessage> findAfter(@Param("roomId") Long roomId, @Param("afterId") Long afterId, Pageable pageable);

    Optional<ChatMessage> findFirstByRoomIdOrderByIdDesc(Long roomId);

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
