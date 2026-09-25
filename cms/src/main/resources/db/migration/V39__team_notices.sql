-- 공지 범위: team 이 NULL 이면 전체 공지, 부서 이름이면 그 부서 직원(과 관리자)만 보는 팀 공지 (users.department 와 같은 이름)
ALTER TABLE posts ADD COLUMN team VARCHAR(50) NULL AFTER tag;
