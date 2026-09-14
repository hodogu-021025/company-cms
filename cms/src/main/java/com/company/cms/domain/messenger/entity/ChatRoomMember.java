package com.company.cms.domain.messenger.entity;

import com.company.cms.domain.user.entity.User;
import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapsId;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.LocalDateTime;

// 방 참여자. lastReadMessageId 이후의 메시지가 "안 읽은" 메시지다.
// 새 참여 기록은 ChatRoomMemberRepository.insertIgnore 로만 만든다 (겹치는 요청에도 한 번만, 원격 DB 왕복 한 번으로).
@Entity
@Table(name = "chat_room_members")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@EntityListeners(AuditingEntityListener.class)
public class ChatRoomMember {

    @EmbeddedId
    private ChatRoomMemberId id;

    @MapsId("roomId")
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "room_id", nullable = false)
    private ChatRoom room;

    @MapsId("userId")
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "last_read_message_id")
    private Long lastReadMessageId;

    @CreatedDate
    @Column(name = "joined_at", nullable = false, updatable = false)
    private LocalDateTime joinedAt;

    // 목록 위쪽에 고정한 시각(고정한 순서). 안 고정했으면 null
    @Column(name = "pinned_at")
    private LocalDateTime pinnedAt;

    public boolean isPinned() {
        return pinnedAt != null;
    }

    public void setPinned(boolean pinned) {
        if (pinned && pinnedAt == null) pinnedAt = LocalDateTime.now();
        if (!pinned) pinnedAt = null;
    }

    // 읽은 위치는 앞으로만 간다 (오래된 화면에서 온 갱신이 최신 위치를 되돌리지 않게)
    public void markReadUpTo(Long messageId) {
        if (messageId != null && (lastReadMessageId == null || messageId > lastReadMessageId)) {
            lastReadMessageId = messageId;
        }
    }
}
