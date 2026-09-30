-- 로그인 실패로 계정을 잠그던 방식을 없앴다 (이제 계정+IP 단위로 잠시 막는다, LoginThrottle).
-- 예전 방식으로 비밀번호 5회 실패 때문에 잠긴 계정만 푼다. 관리자가 직접 잠근 계정은 실패 횟수가 5 미만이라 그대로 둔다.
UPDATE users
SET status = 'ACTIVE', failed_login_attempts = 0
WHERE status = 'LOCKED' AND failed_login_attempts >= 5;
