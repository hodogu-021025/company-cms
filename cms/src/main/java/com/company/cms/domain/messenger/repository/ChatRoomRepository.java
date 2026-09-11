package com.company.cms.domain.messenger.repository;

import com.company.cms.domain.messenger.entity.ChatRoom;
import com.company.cms.domain.messenger.entity.ChatRoomType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface ChatRoomRepository extends JpaRepository<ChatRoom, Long> {

    Optional<ChatRoom> findFirstByType(ChatRoomType type);

    Optional<ChatRoom> findByDirectKey(String directKey);

    // 1:1 방 만들기. 두 사람이 동시에 서로를 골라도 direct_key 유니크 제약에 걸려 500 이 나지 않고
    // 한쪽만 INSERT 되며(나머지는 무시), 호출 쪽은 이어서 findByDirectKey 로 그 방을 읽는다.
    @Modifying(clearAutomatically = true)
    @Query(value = "INSERT IGNORE INTO chat_rooms (created_at, updated_at, type, name, direct_key) VALUES (NOW(6), NOW(6), 'DIRECT', NULL, :directKey)", nativeQuery = true)
    int insertDirectIgnore(@Param("directKey") String directKey);
}
