-- 채용 지원서. 공개 페이지에서 로그인 없이 이력서 파일과 함께 접수하고, 관리자가 목록에서 보고 상태를 바꾼다.
-- 공고는 프론트 데이터(careerPostings.ts)라 서버에는 직군·id·제목을 접수 시점 값으로 남긴다.
CREATE TABLE career_applications (
    application_id    BIGINT AUTO_INCREMENT PRIMARY KEY,
    posting_group     VARCHAR(20)  NOT NULL COMMENT '직군 slug (develop 등)',
    posting_id        VARCHAR(80)  NOT NULL COMMENT '공고 id (backend-engineer 등)',
    posting_title     VARCHAR(150) NOT NULL COMMENT '접수 시점의 공고 제목',
    applicant_name    VARCHAR(50)  NOT NULL,
    applicant_email   VARCHAR(100) NOT NULL,
    applicant_phone   VARCHAR(20)  NOT NULL,
    message           VARCHAR(2000) NULL COMMENT '지원자가 남긴 말',
    original_filename VARCHAR(255) NOT NULL COMMENT '이력서 파일 이름',
    stored_url        VARCHAR(500) NOT NULL,
    file_size         BIGINT       NOT NULL,
    content_type      VARCHAR(100) NULL,
    status            VARCHAR(20)  NOT NULL DEFAULT 'RECEIVED' COMMENT 'RECEIVED | REVIEWING | ACCEPTED | REJECTED',
    created_at        DATETIME(6)  NOT NULL,
    updated_at        DATETIME(6)  NOT NULL,
    KEY idx_career_applications_created (created_at),
    KEY idx_career_applications_status (status)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
