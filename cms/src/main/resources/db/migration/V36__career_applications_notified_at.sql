-- 채용 결과 안내 메일을 보낸 시각. 관리자가 합격/불합격을 확정하며 메일을 보내면 채워진다 (안 보냈으면 NULL).
ALTER TABLE career_applications
    ADD COLUMN notified_at DATETIME(6) NULL AFTER status;
