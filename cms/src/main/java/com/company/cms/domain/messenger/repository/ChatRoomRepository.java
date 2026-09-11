package com.company.cms.domain.messenger.repository;

import com.company.cms.domain.messenger.entity.ChatRoom;
import com.company.cms.domain.messenger.entity.ChatRoomType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ChatRoomRepository extends JpaRepository<ChatRoom, Long> {

    Optional<ChatRoom> findFirstByType(ChatRoomType type);

    Optional<ChatRoom> findByDirectKey(String directKey);
}
