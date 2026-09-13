-- 사용자별 글 읽음 기록. 목록의 "N"(새 글) 표시가 글을 열어 본 뒤 사라지게 하는 근거.
CREATE TABLE post_reads (
    post_id  BIGINT      NOT NULL,
    user_id  BIGINT      NOT NULL,
    read_at  DATETIME(6) NOT NULL,
    PRIMARY KEY (post_id, user_id),
    KEY idx_post_reads_user (user_id),
    CONSTRAINT fk_post_reads_post FOREIGN KEY (post_id) REFERENCES posts (post_id) ON DELETE CASCADE,
    CONSTRAINT fk_post_reads_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
