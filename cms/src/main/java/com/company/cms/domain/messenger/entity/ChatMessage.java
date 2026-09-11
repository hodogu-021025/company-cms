package com.company.cms.domain.messenger.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import com.company.cms.domain.user.entity.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "chat_messages")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ChatMessage extends BaseTimeEntity {

    public static final int MAX_LENGTH = 2000;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "message_id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "room_id", nullable = false)
    private ChatRoom room;

    // 계정이 삭제되면 NULL 이 된다 (메시지는 남는다)
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sender_id")
    private User sender;

    // 보낸 시점의 이름. 계정이 삭제돼도 누가 보냈는지 보인다
    @Column(name = "sender_name", length = 50, nullable = false)
    private String senderName;

    @Column(name = "content", length = MAX_LENGTH, nullable = false)
    private String content;

    public ChatMessage(ChatRoom room, User sender, String content) {
        this.room = room;
        this.sender = sender;
        this.senderName = sender.getFullName();
        this.content = content;
    }

    public Long senderIdOrNull() {
        return sender == null ? null : sender.getId();
    }
}
