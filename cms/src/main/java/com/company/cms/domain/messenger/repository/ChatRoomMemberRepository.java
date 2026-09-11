package com.company.cms.domain.messenger.repository;

import com.company.cms.domain.messenger.entity.ChatRoomMember;
import com.company.cms.domain.messenger.entity.ChatRoomMemberId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ChatRoomMemberRepository extends JpaRepository<ChatRoomMember, ChatRoomMemberId> {

    // 내가 참여한 방 전부(방 정보 포함)
    @Query("SELECT m FROM ChatRoomMember m JOIN FETCH m.room WHERE m.id.userId = :userId")
    List<ChatRoomMember> findAllByUserId(@Param("userId") Long userId);

    // 한 방의 참여자 전부(사용자 정보 포함) — 1:1 방의 상대 이름을 찾을 때
    @Query("SELECT m FROM ChatRoomMember m JOIN FETCH m.user WHERE m.id.roomId = :roomId")
    List<ChatRoomMember> findAllByRoomId(@Param("roomId") Long roomId);
}
