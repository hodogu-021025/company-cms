package com.company.cms.domain.messenger.repository;

import com.company.cms.domain.messenger.dto.RoomRow;
import com.company.cms.domain.messenger.entity.ChatRoomMember;
import com.company.cms.domain.messenger.entity.ChatRoomMemberId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ChatRoomMemberRepository extends JpaRepository<ChatRoomMember, ChatRoomMemberId> {

    // 내가 참여한 방 전부(방 정보 포함)
    @Query("SELECT m FROM ChatRoomMember m JOIN FETCH m.room WHERE m.id.userId = :userId")
    List<ChatRoomMember> findAllByUserId(@Param("userId") Long userId);

    // 참여 기록 만들기. 같은 사람의 요청이 겹쳐 들어와도(첫 방 목록을 두 탭에서 동시에 여는 경우 등) PK 충돌로 500 이 나지 않고
    // 한 번만 INSERT 된다. lastReadMessageId 는 "여기까지 읽은 것으로" 시작할 위치(없으면 null).
    @Modifying(clearAutomatically = true)
    @Query(value = "INSERT IGNORE INTO chat_room_members (room_id, user_id, last_read_message_id, joined_at) VALUES (:roomId, :userId, :lastReadMessageId, NOW(6))", nativeQuery = true)
    int insertIgnore(@Param("roomId") Long roomId, @Param("userId") Long userId, @Param("lastReadMessageId") Long lastReadMessageId);

    // 한 방의 내 참여 기록(방·사용자 정보 포함). 메시지 조회·전송 때 권한 확인, 방 정보, 보낸 사람 이름을 쿼리 한 번으로 가져온다
    @Query("SELECT m FROM ChatRoomMember m JOIN FETCH m.room JOIN FETCH m.user WHERE m.id.roomId = :roomId AND m.id.userId = :userId")
    Optional<ChatRoomMember> findMembership(@Param("roomId") Long roomId, @Param("userId") Long userId);

    // 방 목록 전체를 쿼리 한 번으로: 내 참여 방마다 (방, 1:1 상대, 마지막 메시지, 안 읽은 수).
    //  - 상대: 1:1 방의 나 아닌 참여자 (전체 방은 조건에서 빠져 null)
    //  - 마지막 메시지: 방의 최대 id 메시지
    //  - 안 읽은 수: 내 lastReadMessageId 뒤의 메시지 수 (읽은 적 없으면 전부, 삭제된 메시지는 제외)
    // DB 가 원격이라 왕복 한 번이 100ms 를 넘으므로, 방 수와 무관하게 왕복 한 번으로 끝내는 것이 요점이다.
    String ROOM_ROWS = """
        SELECT new com.company.cms.domain.messenger.dto.RoomRow(r, ou, lm,
            COALESCE(u.total, 0L), COALESCE(u.notices, 0L),
            cm.pinnedAt)
        FROM ChatRoomMember cm
        JOIN cm.room r
        LEFT JOIN ChatRoomMember om ON om.room = r AND om.id.userId <> :userId AND r.type = com.company.cms.domain.messenger.entity.ChatRoomType.DIRECT
        LEFT JOIN om.user ou
        LEFT JOIN ChatMessage lm ON lm.room = r AND lm.id = (SELECT MAX(c2.id) FROM ChatMessage c2 WHERE c2.room = r)
        LEFT JOIN (
            SELECT c.room.id AS roomId,
                   COUNT(c) AS total,
                   SUM(CASE WHEN c.noticePostId IS NOT NULL THEN 1L ELSE 0L END) AS notices
            FROM ChatMessage c JOIN ChatRoomMember mine ON mine.room = c.room AND mine.id.userId = :userId
            WHERE c.id > COALESCE(mine.lastReadMessageId, 0) AND c.deletedAt IS NULL
            GROUP BY c.room.id
        ) u ON u.roomId = r.id
        WHERE cm.id.userId = :userId
        """;

    // 1:1 방(direct_key)을 그 방의 마지막 메시지까지 읽은 것으로 옮긴다. 앞으로만 움직이고 원격 DB 왕복 한 번.
    // STAR Bot 방을 알림 카드 쪽 읽음과 맞출 때 쓴다. 같은 요청의 다른 변경이 사라지지 않게 먼저 flush 한다.
    @Modifying(flushAutomatically = true)
    @Query(value = """
        UPDATE chat_room_members m
        JOIN chat_rooms r ON r.room_id = m.room_id AND r.direct_key = :directKey
        SET m.last_read_message_id = (SELECT MAX(c.message_id) FROM chat_messages c WHERE c.room_id = m.room_id)
        WHERE m.user_id = :userId
          AND (SELECT MAX(c2.message_id) FROM chat_messages c2 WHERE c2.room_id = m.room_id) > COALESCE(m.last_read_message_id, 0)
        """, nativeQuery = true)
    int markRoomReadToEnd(@Param("directKey") String directKey, @Param("userId") Long userId);

    // 방 참여자 id (실시간 신호를 받을 사람). 쿼리 한 번
    @Query("SELECT m.id.userId FROM ChatRoomMember m WHERE m.id.roomId = :roomId")
    List<Long> findUserIdsByRoomId(@Param("roomId") Long roomId);

    // 방 참여자마다 어디까지 읽었는지 (읽음 표시: 내 메시지를 아직 안 읽은 사람 수를 세는 데 쓴다)
    @Query("SELECT new com.company.cms.domain.messenger.dto.ReadMark(m.id.userId, m.lastReadMessageId) FROM ChatRoomMember m WHERE m.id.roomId = :roomId")
    List<com.company.cms.domain.messenger.dto.ReadMark> findReadMarks(@Param("roomId") Long roomId);

    @Query(ROOM_ROWS)
    List<RoomRow> findRoomRows(@Param("userId") Long userId);

    @Query(ROOM_ROWS + " AND r.id = :roomId")
    Optional<RoomRow> findRoomRow(@Param("userId") Long userId, @Param("roomId") Long roomId);
}
