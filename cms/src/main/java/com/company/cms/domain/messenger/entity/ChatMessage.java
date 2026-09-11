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

    // 공지 알림 메시지면 그 공지 글 id, 일반 메시지면 null
    @Column(name = "notice_post_id")
    private Long noticePostId;

    // 공지 알림 카드에 보여줄 요약(게시 시점 값)
    @Column(name = "notice_summary", length = 500)
    private String noticeSummary;

    // 공지가 삭제되면 true. 카드는 남기되 링크를 끊고 "삭제된 공지"로 보여준다
    @Column(name = "notice_deleted", nullable = false)
    private boolean noticeDeleted;

    public void markNoticeDeleted() {
        this.noticeDeleted = true;
    }

    public ChatMessage(ChatRoom room, User sender, String content) {
        this.room = room;
        this.sender = sender;
        this.senderName = sender.getFullName();
        this.content = content;
    }

    // 공지 게시 알림. 본문에도 제목을 넣어 방 목록 미리보기에서 바로 보이게 한다
    public static ChatMessage notice(ChatRoom room, User author, Long postId, String title, String summary) {
        ChatMessage message = new ChatMessage(room, author, "📢 새 공지: " + title);
        message.noticePostId = postId;
        message.noticeSummary = summary == null || summary.isBlank() ? null : summary;
        return message;
    }

    public Long senderIdOrNull() {
        return sender == null ? null : sender.getId();
    }
}
