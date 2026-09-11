package com.company.cms.domain.messenger.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "chat_rooms")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ChatRoom extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "room_id")
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", length = 20, nullable = false)
    private ChatRoomType type;

    // 전체 방 이름. 1:1 방은 상대 이름을 그때그때 보여주므로 비워 둔다
    @Column(name = "name", length = 100)
    private String name;

    // 1:1 방 중복 방지 키 "작은userId:큰userId"
    @Column(name = "direct_key", length = 50)
    private String directKey;

    public static ChatRoom direct(Long userA, Long userB) {
        ChatRoom room = new ChatRoom();
        room.type = ChatRoomType.DIRECT;
        room.directKey = directKeyOf(userA, userB);
        return room;
    }

    public static String directKeyOf(Long userA, Long userB) {
        return Math.min(userA, userB) + ":" + Math.max(userA, userB);
    }
}
