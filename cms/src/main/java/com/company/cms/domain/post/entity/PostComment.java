package com.company.cms.domain.post.entity;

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

// 공지·게시글 댓글. parent 가 있으면 답글 (한 단계만). 지우면 deletedAt 만 찍고 본문은 안내 문구로 바꾼다
@Entity
@Table(name = "post_comments")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class PostComment extends BaseTimeEntity {

    public static final int MAX_LENGTH = 1000;
    public static final String DELETED_TEXT = "삭제된 댓글입니다";
    // 고치기는 쓴 지 이 시간 안에만 (채팅 메시지와 같은 기준). 삭제는 제한 없음
    public static final java.time.Duration EDIT_WINDOW = java.time.Duration.ofMinutes(5);

    public boolean isEditableAt(java.time.LocalDateTime now) {
        return !isDeleted() && getCreatedAt() != null && getCreatedAt().plus(EDIT_WINDOW).isAfter(now);
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "comment_id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "post_id", nullable = false)
    private Post post;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "author_id", nullable = false)
    private User author;

    // 답글이면 원 댓글 (원 댓글은 늘 최상위 댓글이다)
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_id")
    private PostComment parent;

    @Column(name = "content", length = MAX_LENGTH, nullable = false)
    private String content;

    // 작성자가 고친 시각 (안 고쳤으면 null)
    @Column(name = "edited_at")
    private LocalDateTime editedAt;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    public PostComment(Post post, User author, PostComment parent, String content) {
        this.post = post;
        this.author = author;
        this.parent = parent;
        this.content = content;
    }

    public boolean isDeleted() {
        return deletedAt != null;
    }

    public void edit(String content, LocalDateTime at) {
        this.content = content;
        this.editedAt = at;
    }

    public void softDelete(LocalDateTime at) {
        this.deletedAt = at;
        this.content = DELETED_TEXT;
    }
}
