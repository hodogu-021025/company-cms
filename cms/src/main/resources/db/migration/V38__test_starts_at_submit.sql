-- 적성검사는 이력서를 내는 순간 시작된다: "검사 대기(TEST_PENDING)" 상태가 없어지고 "검사 중(TEST_IN_PROGRESS)"이 된다.
-- 관리자의 "검토 중(REVIEWING)" 상태도 없앤다 (접수로 되돌린다)
UPDATE career_applications SET status = 'TEST_IN_PROGRESS' WHERE status = 'TEST_PENDING';
UPDATE career_applications SET status = 'RECEIVED' WHERE status = 'REVIEWING';
