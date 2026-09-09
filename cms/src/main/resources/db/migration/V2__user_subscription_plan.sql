-- 구독을 on/off(subscribed)에서 플랜(FREE/LITE/PRO/SUPER)으로 확장한다.
-- 기존 구독자는 유일했던 유료 플랜인 PRO로 옮기고, 이후 subscribed 컬럼은 plan != 'FREE'로 대체된다.
ALTER TABLE users ADD COLUMN plan VARCHAR(20) NOT NULL DEFAULT 'FREE' AFTER subscribed;
UPDATE users SET plan = 'PRO' WHERE subscribed = b'1';
ALTER TABLE users DROP COLUMN subscribed;
