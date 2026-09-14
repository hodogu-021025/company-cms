-- 근태 2단계: 휴가 신청·잔여·승인.
-- 승인은 두 단계다: 같은 부서 팀장(ROLE_MANAGER) → 관리자(ROLE_ADMIN). 신청자가 팀장이나 관리자면 팀장 단계를 건너뛴다.
--  status : PENDING(진행 중) / APPROVED / REJECTED / CANCELED
--  step   : 지금 누구 차례인지. TEAM_LEAD / ADMIN / DONE(끝남)
--  days   : 평일 기준 일수. 반차는 0.5. 병가는 일수는 세지만 연차에서 빼지 않는다.
-- 승인·반려한 사람 계정이 삭제되면 이름만 남기고(note 와 별개) 참조는 NULL 로 둔다. 신청자 계정이 삭제되면 신청도 지운다.
CREATE TABLE leave_requests (
    leave_id             BIGINT       NOT NULL AUTO_INCREMENT,
    created_at           DATETIME(6)  NOT NULL,
    updated_at           DATETIME(6)  NOT NULL,
    user_id              BIGINT       NOT NULL,
    type                 VARCHAR(20)  NOT NULL,
    start_date           DATE         NOT NULL,
    end_date             DATE         NOT NULL,
    days                 DECIMAL(4,1) NOT NULL,
    reason               VARCHAR(500) NULL,
    status               VARCHAR(20)  NOT NULL,
    step                 VARCHAR(20)  NOT NULL,
    team_lead_id         BIGINT       NULL,
    team_lead_decided_at DATETIME(6)  NULL,
    team_lead_note       VARCHAR(200) NULL,
    admin_id             BIGINT       NULL,
    admin_decided_at     DATETIME(6)  NULL,
    admin_note           VARCHAR(200) NULL,
    PRIMARY KEY (leave_id),
    KEY idx_leave_user_start (user_id, start_date),
    KEY idx_leave_status_step (status, step),
    CONSTRAINT fk_leave_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    CONSTRAINT fk_leave_team_lead FOREIGN KEY (team_lead_id) REFERENCES users (user_id) ON DELETE SET NULL,
    CONSTRAINT fk_leave_admin FOREIGN KEY (admin_id) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- 연도별 연차. 처음 조회할 때 기본 부여일수(15일)로 행이 만들어지고, 최종 승인 때 used 가 늘어난다.
CREATE TABLE leave_balances (
    user_id    BIGINT       NOT NULL,
    leave_year INT          NOT NULL,
    granted    DECIMAL(4,1) NOT NULL,
    used       DECIMAL(4,1) NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, leave_year),
    CONSTRAINT fk_leave_balance_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
