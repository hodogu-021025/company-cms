-- 기준 스키마. Hibernate ddl-auto=update가 만들어 온 실제 개발 DB 구조를 그대로 옮긴 것이라
-- 컬럼 타입/정밀도(datetime(6), bit(1) 등)가 엔티티 매핑과 정확히 일치한다 (ddl-auto=validate 통과 전제).
-- 이미 운영 중인 DB에는 baseline-on-migrate로 이 파일을 건너뛰고 V2부터 적용된다.

CREATE TABLE roles (
    role_id     BIGINT       NOT NULL AUTO_INCREMENT,
    created_at  DATETIME(6)  NOT NULL,
    description VARCHAR(255) NULL,
    role_name   VARCHAR(50)  NOT NULL,
    PRIMARY KEY (role_id),
    UNIQUE KEY uk_roles_role_name (role_name)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE users (
    user_id               BIGINT       NOT NULL AUTO_INCREMENT,
    created_at            DATETIME(6)  NOT NULL,
    updated_at            DATETIME(6)  NOT NULL,
    department            VARCHAR(50)  NULL,
    email                 VARCHAR(100) NOT NULL,
    failed_login_attempts INT          NOT NULL,
    full_name             VARCHAR(50)  NOT NULL,
    last_login_at         DATETIME(6)  NULL,
    password_hash         VARCHAR(255) NOT NULL,
    status                VARCHAR(20)  NOT NULL,
    username              VARCHAR(50)  NOT NULL,
    -- 이 시각 이전에 발급된 리프레시 토큰은 AuthService.refresh()에서 거부된다.
    password_changed_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    phone_number          VARCHAR(20)  NULL,
    subscribed            BIT(1)       NOT NULL,
    PRIMARY KEY (user_id),
    UNIQUE KEY uk_users_email (email),
    UNIQUE KEY uk_users_username (username)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE user_roles (
    assigned_at DATETIME(6) NOT NULL,
    role_id     BIGINT      NOT NULL,
    user_id     BIGINT      NOT NULL,
    PRIMARY KEY (role_id, user_id),
    KEY idx_user_roles_user (user_id),
    CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles (role_id),
    CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users (user_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE categories (
    category_id  BIGINT      NOT NULL AUTO_INCREMENT,
    access_level VARCHAR(20) NOT NULL,
    created_at   DATETIME(6) NOT NULL,
    is_active    BIT(1)      NOT NULL,
    name         VARCHAR(50) NOT NULL,
    slug         VARCHAR(50) NOT NULL,
    sort_order   INT         NOT NULL,
    PRIMARY KEY (category_id),
    UNIQUE KEY uk_categories_slug (slug)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE posts (
    post_id      BIGINT       NOT NULL AUTO_INCREMENT,
    created_at   DATETIME(6)  NOT NULL,
    updated_at   DATETIME(6)  NOT NULL,
    content      LONGTEXT     NOT NULL,
    deleted_at   DATETIME(6)  NULL,
    is_pinned    BIT(1)       NOT NULL,
    published_at DATETIME     NULL,
    status       VARCHAR(20)  NOT NULL,
    summary      VARCHAR(500) NULL,
    title        VARCHAR(255) NOT NULL,
    view_count   BIGINT       NOT NULL,
    author_id    BIGINT       NOT NULL,
    category_id  BIGINT       NOT NULL,
    PRIMARY KEY (post_id),
    KEY idx_posts_author (author_id),
    KEY idx_posts_category (category_id),
    -- 제목+본문 키워드 검색용(PostRepository.searchPostsByCursor의 MATCH ... AGAINST).
    -- 기본 파서는 한글을 공백 단위로만 토큰화해 부분 검색이 안 되므로 ngram 파서를 쓴다.
    FULLTEXT KEY ft_posts_title_content (title, content) WITH PARSER ngram,
    CONSTRAINT fk_posts_author FOREIGN KEY (author_id) REFERENCES users (user_id),
    CONSTRAINT fk_posts_category FOREIGN KEY (category_id) REFERENCES categories (category_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE post_attachments (
    attachment_id     BIGINT       NOT NULL AUTO_INCREMENT,
    content_type      VARCHAR(100) NOT NULL,
    created_at        DATETIME(6)  NOT NULL,
    file_size         BIGINT       NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    stored_url        VARCHAR(500) NOT NULL,
    post_id           BIGINT       NOT NULL,
    PRIMARY KEY (attachment_id),
    KEY idx_post_attachments_post (post_id),
    CONSTRAINT fk_post_attachments_post FOREIGN KEY (post_id) REFERENCES posts (post_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE inquiries (
    inquiry_id           BIGINT       NOT NULL AUTO_INCREMENT,
    created_at           DATETIME(6)  NOT NULL,
    updated_at           DATETIME(6)  NOT NULL,
    email                VARCHAR(100) NOT NULL,
    inquirer_name        VARCHAR(50)  NOT NULL,
    message              TEXT         NOT NULL,
    phone                VARCHAR(30)  NULL,
    status               VARCHAR(20)  NOT NULL,
    subject              VARCHAR(255) NOT NULL,
    assigned_user_id     BIGINT       NULL,
    submitted_by_user_id BIGINT       NULL,
    PRIMARY KEY (inquiry_id),
    KEY idx_inquiries_assigned_user (assigned_user_id),
    KEY idx_inquiries_submitted_by_user (submitted_by_user_id),
    CONSTRAINT fk_inquiries_assigned_user FOREIGN KEY (assigned_user_id) REFERENCES users (user_id),
    CONSTRAINT fk_inquiries_submitted_by_user FOREIGN KEY (submitted_by_user_id) REFERENCES users (user_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE inquiry_answers (
    answer_id      BIGINT      NOT NULL AUTO_INCREMENT,
    answer_content TEXT        NOT NULL,
    answered_at    DATETIME(6) NOT NULL,
    author_id      BIGINT      NOT NULL,
    inquiry_id     BIGINT      NOT NULL,
    PRIMARY KEY (answer_id),
    KEY idx_inquiry_answers_author (author_id),
    KEY idx_inquiry_answers_inquiry (inquiry_id),
    CONSTRAINT fk_inquiry_answers_author FOREIGN KEY (author_id) REFERENCES users (user_id),
    CONSTRAINT fk_inquiry_answers_inquiry FOREIGN KEY (inquiry_id) REFERENCES inquiries (inquiry_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE inquiry_attachments (
    attachment_id     BIGINT       NOT NULL AUTO_INCREMENT,
    content_type      VARCHAR(100) NOT NULL,
    created_at        DATETIME(6)  NOT NULL,
    file_size         BIGINT       NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    stored_url        VARCHAR(500) NOT NULL,
    inquiry_id        BIGINT       NOT NULL,
    PRIMARY KEY (attachment_id),
    KEY idx_inquiry_attachments_inquiry (inquiry_id),
    CONSTRAINT fk_inquiry_attachments_inquiry FOREIGN KEY (inquiry_id) REFERENCES inquiries (inquiry_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE access_logs (
    log_id      BIGINT       NOT NULL AUTO_INCREMENT,
    accessed_at DATETIME(6)  NOT NULL,
    ip_address  VARCHAR(45)  NOT NULL,
    request_uri VARCHAR(255) NOT NULL,
    user_agent  VARCHAR(500) NULL,
    PRIMARY KEY (log_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
