-- 지원서에 지원한 계정을 연결한다 (지원현황: 로그인한 회원이 자기 지원서를 본다).
-- 이전 지원서는 접수 당시 계정 이메일과 같은 계정을 찾아 채운다. 계정이 탈퇴하면 연결만 끊고 지원서는 남긴다.
ALTER TABLE career_applications
    ADD COLUMN applicant_user_id BIGINT NULL AFTER applicant_phone,
    ADD KEY idx_career_applications_user (applicant_user_id),
    ADD CONSTRAINT fk_career_applications_user FOREIGN KEY (applicant_user_id) REFERENCES users (user_id) ON DELETE SET NULL;

UPDATE career_applications a
JOIN users u ON LOWER(u.email) = a.applicant_email
SET a.applicant_user_id = u.user_id
WHERE a.applicant_user_id IS NULL;
