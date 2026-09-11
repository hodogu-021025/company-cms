package com.company.cms.domain.messenger.repository;

import com.company.cms.domain.messenger.entity.ChatMessage;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {

    // 방의 최근 메시지(최신순). 처음 열 때 마지막 N개를 가져와 화면에서 뒤집어 보여준다
    @Query("SELECT m FROM ChatMessage m LEFT JOIN FETCH m.sender WHERE m.room.id = :roomId ORDER BY m.id DESC")
    List<ChatMessage> findLatest(@Param("roomId") Long roomId, Pageable pageable);

    // afterId 뒤에 온 메시지(오래된 순). 열어 둔 방을 주기적으로 갱신할 때
    @Query("SELECT m FROM ChatMessage m LEFT JOIN FETCH m.sender WHERE m.room.id = :roomId AND m.id > :afterId ORDER BY m.id ASC")
    List<ChatMessage> findAfter(@Param("roomId") Long roomId, @Param("afterId") Long afterId, Pageable pageable);

    Optional<ChatMessage> findFirstByRoomIdOrderByIdDesc(Long roomId);

    List<ChatMessage> findAllByNoticePostId(Long noticePostId);

    long countByRoomId(Long roomId);

    long countByRoomIdAndIdGreaterThan(Long roomId, Long messageId);
}
