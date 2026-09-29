-- 팀장용 채용 관리 목록·알림 카드: 자기 부서 직군(posting_group)과 상태로 거르고 최신순으로 한 페이지씩 읽는다
ALTER TABLE career_applications
    ADD INDEX idx_career_applications_group_status (posting_group, status, created_at);
