package com.company.cms.domain.post.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import com.company.cms.domain.user.entity.User;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "posts")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Post extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "post_id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "author_id", nullable = false)
    private User author;

    @Column(name = "title", length = 255, nullable = false)
    private String title;

    // 세부 카테고리(말머리). 공지: NOTICE/IMPORTANT/EVENT, 게시판: GENERAL/ANONYMOUS
    @Enumerated(EnumType.STRING)
    @Column(name = "tag", length = 20, nullable = false)
    private PostTag tag;

    @Lob
    @Column(name = "content", columnDefinition = "LONGTEXT", nullable = false)
    private String content;

    @Column(name = "summary", length = 500)
    private String summary;

    // 조회수는 PostRepository.increaseViewCount 의 UPDATE 한 문장(view_count + 1)으로만 올린다. updatable = false 라
    // 아래 increaseViewCount() 로 메모리 값을 맞춰도 더티 체크에 걸리지 않아, 글 전체(LONGTEXT 본문 포함)를 다시 쓰는 UPDATE 가 나가지 않는다
    @Column(name = "view_count", nullable = false, updatable = false)
    private Long viewCount;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private PostStatus status;

    @Column(name = "is_pinned", nullable = false)
    private boolean isPinned;

    @Column(name = "published_at")
    private LocalDateTime publishedAt;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    @OneToMany(mappedBy = "post", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<PostAttachment> attachments = new ArrayList<>();

    @Builder
    public Post(Category category, User author, String title, PostTag tag, String content, String summary, PostStatus status) {
        this.category = category;
        this.author = author;
        this.title = title;
        this.tag = (tag != null) ? tag : PostTag.GENERAL;
        this.content = content;
        this.summary = summary;
        this.viewCount = 0L;
        this.isPinned = false; // 관리자 전용 pin()/unpin()으로만 변경
        this.status = (status != null) ? status : PostStatus.PUBLISHED;
        // DRAFT일 경우 null, 즉시 발행일 경우 현재 시각 기록
        this.publishedAt = (this.status == PostStatus.PUBLISHED) ? LocalDateTime.now() : null;
    }

    public void publish() {
        this.status = PostStatus.PUBLISHED;
        if (this.publishedAt == null) {
            this.publishedAt = LocalDateTime.now();
        }
    }

    public void increaseViewCount() {
        this.viewCount++;
    }

    public void softDelete() {
        this.deletedAt = LocalDateTime.now();
    }

    // tag 가 null 이면 말머리는 그대로 둔다
    public void update(String title, PostTag tag, String content, String summary) {
        this.title = title;
        if (tag != null) this.tag = tag;
        this.content = content;
        this.summary = summary;
    }

    // 익명게시판 글은 작성자를 숨긴다 (본인과 관리자에게만 보인다)
    public boolean isAnonymous() {
        return tag == PostTag.ANONYMOUS;
    }

    public void pin() {
        this.isPinned = true;
    }

    public void unpin() {
        this.isPinned = false;
    }
}
