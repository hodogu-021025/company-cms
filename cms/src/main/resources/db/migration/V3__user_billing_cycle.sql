-- 구독 결제 주기(월간/연간). 연간은 15% 할인된 요금이 적용된다는 것을 프론트가 표시하며,
-- 실제 결제 연동이 없는 데모라 서버는 선택값만 보관한다. FREE 플랜은 항상 MONTHLY로 둔다.
ALTER TABLE users ADD COLUMN billing_cycle VARCHAR(20) NOT NULL DEFAULT 'MONTHLY' AFTER plan;
