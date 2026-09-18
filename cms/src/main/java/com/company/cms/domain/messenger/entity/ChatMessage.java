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

import java.time.LocalDateTime;

@Entity
@Table(name = "chat_messages")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ChatMessage extends BaseTimeEntity {

    public static final int MAX_LENGTH = 2000;
    // 삭제된 메시지의 본문. 방 목록 미리보기·검색에도 이 글이 보인다
    public static final String DELETED_TEXT = "삭제된 메시지입니다";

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

    // 메시지에 붙은 파일 하나. 파일이 없으면 네 값 모두 null
    @Column(name = "attachment_filename", length = 255)
    private String attachmentFilename;

    @Column(name = "attachment_stored_url", length = 500)
    private String attachmentStoredUrl;

    @Column(name = "attachment_size")
    private Long attachmentSize;

    @Column(name = "attachment_content_type", length = 100)
    private String attachmentContentType;

    // 답장이면 원본 메시지. 원본이 지워지면 null 이 된다 (답장 자체는 남는다)
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reply_to_id")
    private ChatMessage replyTo;

    // 보낸 사람이 마지막으로 고친 시각 (안 고쳤으면 null)
    @Column(name = "edited_at")
    private LocalDateTime editedAt;

    // 소프트 삭제 시각. 행은 남고 본문은 DELETED_TEXT, 첨부는 비운다
    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;
    public ChatMessage(ChatRoom room, User sender, String content) {
        this.room = room;
        this.sender = sender;
        this.senderName = sender.getFullName();
        this.content = content;
    }

    // 보낸 사람 이름을 이미 알 때 (봇 알림). 보낸 사람은 참조만 두어 사용자 행을 읽지 않는다
    public ChatMessage(ChatRoom room, User sender, String senderName, String content) {
        this.room = room;
        this.sender = sender;
        this.senderName = senderName;
        this.content = content;
    }

    // 어떤 메시지에 대한 답인지 표시한다. 같은 방의 메시지여야 한다 (서비스가 확인한다)
    public void replyTo(ChatMessage original) {
        this.replyTo = original;
    }

    // 공지 게시 알림. 본문에도 제목을 넣어 방 목록 미리보기에서 바로 보이게 한다
    public static ChatMessage notice(ChatRoom room, User author, Long postId, String title, String summary) {
        ChatMessage message = new ChatMessage(room, author, "");
        message.noticePostId = postId;
        message.updateNotice(title, summary);
        return message;
    }

    // 공지가 수정되면 카드의 제목·요약도 따라간다
    public void updateNotice(String title, String summary) {
        this.content = "📢 새 공지: " + title;
        this.noticeSummary = summary == null || summary.isBlank() ? null : summary;
    }

    // 파일이 붙은 메시지. 글이 없으면 방 목록 미리보기에 파일 이름이 보이도록 본문을 "📎 이름" 으로 채운다
    public static ChatMessage withAttachment(ChatRoom room, User sender, String content,
                                             String filename, String storedUrl, long size, String contentType) {
        String text = content == null || content.isBlank() ? "📎 " + filename : content.strip();
        ChatMessage message = new ChatMessage(room, sender, text);
        message.attachmentFilename = filename;
        message.attachmentStoredUrl = storedUrl;
        message.attachmentSize = size;
        message.attachmentContentType = contentType;
        return message;
    }

    public boolean hasAttachment() {
        return attachmentStoredUrl != null;
    }

    public boolean isDeleted() {
        return deletedAt != null;
    }

    // 본문 고치기. 첨부가 있는 메시지는 함께 적은 글만 바뀐다
    public void edit(String content) {
        this.content = content;
        this.editedAt = LocalDateTime.now();
    }

    // 소프트 삭제: 본문을 안내 문구로 바꾸고 첨부 정보를 비운다 (파일 자체는 서비스가 저장소에서 지운다)
    public void softDelete() {
        this.deletedAt = LocalDateTime.now();
        this.content = DELETED_TEXT;
        this.noticeSummary = null;
        this.attachmentFilename = null;
        this.attachmentStoredUrl = null;
        this.attachmentSize = null;
        this.attachmentContentType = null;
    }

    public Long senderIdOrNull() {
        return sender == null ? null : sender.getId();
    }
}
