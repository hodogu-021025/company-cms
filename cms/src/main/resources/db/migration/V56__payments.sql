-- 모의 결제 (데모: 실제 돈은 오가지 않는다). 구독 결제·변경·해지 환불·자동 갱신을 거래 한 건씩 남긴다.
-- 계정을 지워도 결제 기록은 남도록 구매자 이름·이메일을 함께 적고, user_id 만 NULL 로 바꾼다
CREATE TABLE payments (
    payment_id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id            VARCHAR(40)  NOT NULL COMMENT '주문번호 (STAR-…)',
    user_id             BIGINT       NULL,
    buyer_name          VARCHAR(50)  NOT NULL,
    buyer_email         VARCHAR(100) NOT NULL,
    kind                VARCHAR(10)  NOT NULL COMMENT 'PAYMENT 결제 / REFUND 환불',
    reason              VARCHAR(20)  NOT NULL COMMENT 'NEW 신규 / CHANGE 변경 / RENEWAL 자동 갱신 / CANCEL 해지 / ADMIN 관리자 환불',
    plan                VARCHAR(20)  NOT NULL,
    billing_cycle       VARCHAR(20)  NOT NULL,
    amount              INT          NOT NULL COMMENT '원. 환불도 양수로 적는다',
    card_brand          VARCHAR(20)  NULL,
    card_last4          CHAR(4)      NULL,
    approval_no         VARCHAR(20)  NOT NULL,
    period_start        DATETIME(6)  NULL COMMENT '결제가 덮는 이용 기간 (결제만)',
    period_end          DATETIME(6)  NULL,
    original_payment_id BIGINT       NULL COMMENT '환불이면 환불한 결제',
    created_at          DATETIME(6)  NOT NULL,
    CONSTRAINT uk_payments_order UNIQUE (order_id),
    CONSTRAINT uk_payments_original UNIQUE (original_payment_id),
    CONSTRAINT fk_payments_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE SET NULL,
    CONSTRAINT fk_payments_original FOREIGN KEY (original_payment_id) REFERENCES payments (payment_id),
    INDEX idx_payments_user (user_id, payment_id),
    INDEX idx_payments_created (created_at)
);

-- 지금 이용 기간이 끝나는 시각 (이때 자동 갱신 결제가 일어난다). 미구독이면 NULL
ALTER TABLE users ADD COLUMN subscription_ends_at DATETIME(6) NULL COMMENT '이번 이용 기간 끝 (자동 갱신 시각)';
UPDATE users
SET subscription_ends_at = DATE_ADD(subscribed_at, INTERVAL IF(billing_cycle = 'YEARLY', 12, 1) MONTH)
WHERE plan <> 'FREE' AND subscribed_at IS NOT NULL;
