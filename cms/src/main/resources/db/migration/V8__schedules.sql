-- 인트라넷 일정. 하루 안에서 1시간 단위(start_hour ~ end_hour, end 는 배타)로 잡는다.
-- type: PERSONAL(본인만 조회) / TEAM(직원 전체) / OTHER(기타, 직원 전체)
-- 계정이 삭제되면 그 사람의 일정도 함께 지운다.
CREATE TABLE schedules (
    schedule_id   BIGINT       NOT NULL AUTO_INCREMENT,
    created_at    DATETIME(6)  NOT NULL,
    updated_at    DATETIME(6)  NOT NULL,
    schedule_date DATE         NOT NULL,
    start_hour    TINYINT      NOT NULL,
    end_hour      TINYINT      NOT NULL,
    type          VARCHAR(20)  NOT NULL,
    title         VARCHAR(100) NOT NULL,
    description   TEXT         NULL,
    owner_id      BIGINT       NOT NULL,
    PRIMARY KEY (schedule_id),
    KEY idx_schedules_date (schedule_date),
    KEY idx_schedules_owner (owner_id),
    CONSTRAINT fk_schedules_owner FOREIGN KEY (owner_id) REFERENCES users (user_id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
