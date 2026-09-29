-- 부서로 사람을 거르는 조회(팀 근태, 근태 정정 결정함, 휴가·정정 알림 대상, 휴가 결정함)가 users 를 다 훑지 않게 한다
CREATE INDEX idx_users_department ON users (department);
