-- 전자결재 1차: 기안서·지출결의서. 결재선은 자동(기안자 부서 팀장 → 관리자)이고, 기안자가 참조자를 붙일 수 있다.
-- 사람이 부서를 옮기거나 퇴사해도 문서가 그대로 보이도록 이름·부서를 함께 적어 둔다
CREATE TABLE approval_documents (
    document_id         BIGINT AUTO_INCREMENT PRIMARY KEY,
    doc_no              VARCHAR(20)  NULL COMMENT '문서번호 (2026-0001). 처음 상신할 때 매긴다',
    form                VARCHAR(20)  NOT NULL COMMENT 'GENERAL 기안서 / EXPENSE 지출결의서',
    title               VARCHAR(200) NOT NULL,
    content             TEXT         NOT NULL,
    amount              BIGINT       NULL COMMENT '지출결의서: 금액(원)',
    expense_date        DATE         NULL COMMENT '지출결의서: 지출일',
    payee               VARCHAR(100) NULL COMMENT '지출결의서: 거래처·사용처',
    drafter_id          BIGINT       NOT NULL,
    drafter_name        VARCHAR(50)  NOT NULL,
    drafter_department  VARCHAR(50)  NULL,
    status              VARCHAR(20)  NOT NULL COMMENT 'DRAFT 임시저장 / IN_PROGRESS 진행 중 / APPROVED 승인 / REJECTED 반려 / WITHDRAWN 회수',
    current_step        INT          NULL COMMENT '진행 중이면 지금 결재할 단계 순서',
    submitted_at        DATETIME(6)  NULL,
    completed_at        DATETIME(6)  NULL,
    created_at          DATETIME(6)  NOT NULL,
    updated_at          DATETIME(6)  NOT NULL,
    CONSTRAINT uk_approval_doc_no UNIQUE (doc_no),
    CONSTRAINT fk_approval_drafter FOREIGN KEY (drafter_id) REFERENCES users (user_id),
    INDEX idx_approval_drafter (drafter_id, document_id),
    INDEX idx_approval_status_step (status, current_step)
);

-- 결재선: 단계마다 누가 결재할 차례인지(역할)와, 결재한 뒤에는 그 사람·결정·의견
CREATE TABLE approval_steps (
    step_id        BIGINT AUTO_INCREMENT PRIMARY KEY,
    document_id    BIGINT       NOT NULL,
    step_order     INT          NOT NULL,
    role           VARCHAR(20)  NOT NULL COMMENT 'TEAM_LEAD 기안자 부서 팀장 / ADMIN 관리자',
    department     VARCHAR(50)  NULL COMMENT 'TEAM_LEAD 단계: 결재할 팀장의 부서',
    decision       VARCHAR(20)  NULL COMMENT 'APPROVED / REJECTED (결정 전이면 NULL)',
    decider_id     BIGINT       NULL,
    decider_name   VARCHAR(50)  NULL,
    decided_at     DATETIME(6)  NULL,
    comment        VARCHAR(500) NULL,
    CONSTRAINT uk_approval_step UNIQUE (document_id, step_order),
    CONSTRAINT fk_approval_step_doc FOREIGN KEY (document_id) REFERENCES approval_documents (document_id) ON DELETE CASCADE,
    CONSTRAINT fk_approval_step_decider FOREIGN KEY (decider_id) REFERENCES users (user_id) ON DELETE SET NULL,
    INDEX idx_approval_step_decider (decider_id, document_id)
);

-- 참조자: 결재하지 않고 문서를 읽기만 한다
CREATE TABLE approval_ccs (
    document_id  BIGINT      NOT NULL,
    user_id      BIGINT      NOT NULL,
    user_name    VARCHAR(50) NOT NULL,
    PRIMARY KEY (document_id, user_id),
    CONSTRAINT fk_approval_cc_doc FOREIGN KEY (document_id) REFERENCES approval_documents (document_id) ON DELETE CASCADE,
    CONSTRAINT fk_approval_cc_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    INDEX idx_approval_cc_user (user_id, document_id)
);

-- 처리 이력: 상신·승인·반려·회수를 쌓기만 하고 고치지 않는다
CREATE TABLE approval_history (
    history_id   BIGINT AUTO_INCREMENT PRIMARY KEY,
    document_id  BIGINT       NOT NULL,
    action       VARCHAR(20)  NOT NULL COMMENT 'SUBMIT / APPROVE / REJECT / WITHDRAW',
    actor_id     BIGINT       NULL,
    actor_name   VARCHAR(50)  NOT NULL,
    comment      VARCHAR(500) NULL,
    created_at   DATETIME(6)  NOT NULL,
    CONSTRAINT fk_approval_history_doc FOREIGN KEY (document_id) REFERENCES approval_documents (document_id) ON DELETE CASCADE,
    CONSTRAINT fk_approval_history_actor FOREIGN KEY (actor_id) REFERENCES users (user_id) ON DELETE SET NULL,
    INDEX idx_approval_history_doc (document_id, history_id)
);

CREATE TABLE approval_attachments (
    attachment_id      BIGINT AUTO_INCREMENT PRIMARY KEY,
    document_id        BIGINT       NOT NULL,
    original_filename  VARCHAR(255) NOT NULL,
    stored_url         VARCHAR(500) NOT NULL,
    file_size          BIGINT       NOT NULL,
    content_type       VARCHAR(100) NOT NULL,
    created_at         DATETIME(6)  NOT NULL,
    CONSTRAINT fk_approval_attachment_doc FOREIGN KEY (document_id) REFERENCES approval_documents (document_id) ON DELETE CASCADE,
    INDEX idx_approval_attachment_doc (document_id)
);

-- 해마다 문서번호를 1번부터 매기는 카운터 (INSERT ... ON DUPLICATE KEY UPDATE 로 한 번에 올려 겹치지 않게)
CREATE TABLE approval_doc_counters (
    year     INT PRIMARY KEY,
    last_no  INT NOT NULL
);
