-- 인트라넷 왼쪽 "알림" 카드에 쌓이는 사용자별 알림. 확인(read_at)하면 카드에서 빠진다.
-- 지금은 휴가 결정 결과(1차 승인·최종 승인·반려)를 신청자에게 남긴다. 결정할 차례인 신청은 따로 계산해 보여주므로 여기 쌓지 않는다.
CREATE TABLE notifications (
    notification_id BIGINT       NOT NULL AUTO_INCREMENT,
    user_id         BIGINT       NOT NULL,
    type            VARCHAR(30)  NOT NULL,
    title           VARCHAR(100) NOT NULL,
    body            VARCHAR(500) NULL,
    link            VARCHAR(200) NULL,
    created_at      DATETIME(6)  NOT NULL,
    read_at         DATETIME(6)  NULL,
    PRIMARY KEY (notification_id),
    KEY idx_notifications_user_read (user_id, read_at),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
