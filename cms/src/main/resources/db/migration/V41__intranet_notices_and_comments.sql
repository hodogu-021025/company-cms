-- 공지사항은 인트라넷(직원·관리자) 전용이 된다. 공개 사이트의 공지 목록·상세와 홈의 공지 섹션은 없어진다
UPDATE categories SET access_level = 'EMPLOYEE' WHERE slug = 'notice';

-- 공지·게시글 댓글. parent_id 가 있으면 답글 (한 단계만: 답글의 답글은 같은 부모 아래에 붙는다).
-- 지우면 deleted_at 만 찍는다 (답글이 달린 댓글은 "삭제된 댓글입니다"로 자리를 지킨다).
-- 글이나 작성자 계정이 지워지면 댓글도 함께 지워진다
CREATE TABLE post_comments (
    comment_id BIGINT        NOT NULL AUTO_INCREMENT,
    post_id    BIGINT        NOT NULL,
    author_id  BIGINT        NOT NULL,
    parent_id  BIGINT        NULL,
    content    VARCHAR(1000) NOT NULL,
    created_at DATETIME(6)   NOT NULL,
    updated_at DATETIME(6)   NOT NULL,
    edited_at  DATETIME(6)   NULL,
    deleted_at DATETIME(6)   NULL,
    PRIMARY KEY (comment_id),
    KEY idx_post_comments_post (post_id, comment_id),
    CONSTRAINT fk_post_comments_post FOREIGN KEY (post_id) REFERENCES posts (post_id) ON DELETE CASCADE,
    CONSTRAINT fk_post_comments_author FOREIGN KEY (author_id) REFERENCES users (user_id) ON DELETE CASCADE,
    CONSTRAINT fk_post_comments_parent FOREIGN KEY (parent_id) REFERENCES post_comments (comment_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
