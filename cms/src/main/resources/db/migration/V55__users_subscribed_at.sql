-- 구독(유료 플랜)을 시작하거나 플랜·결제 주기를 바꾼 시각. 마이페이지가 구독 시작일과 다음 결제 예정일을 보여준다.
-- 미구독(FREE)이면 NULL. 이미 구독 중인 계정은 시작일을 알 수 없어 이 변경 시각으로 채운다
ALTER TABLE users ADD COLUMN subscribed_at DATETIME(6) NULL COMMENT '구독 시작·변경 시각 (미구독이면 NULL)';
UPDATE users SET subscribed_at = NOW(6) WHERE plan <> 'FREE';
