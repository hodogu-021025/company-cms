-- 채용 지원서 이력서 보관 기간: 결과가 정해진 시각(decided_at)부터 세어, 기간이 지나면 이력서 파일을 지우고(resume_purged_at)
-- 지원 기록은 남긴다. 파일을 지운 지원서는 stored_url 이 비어 있다
ALTER TABLE career_applications
    ADD COLUMN decided_at DATETIME(6) NULL COMMENT '합격·불합격·적성검사 탈락이 정해진 시각',
    ADD COLUMN resume_purged_at DATETIME(6) NULL COMMENT '보관 기간이 지나 이력서 파일을 지운 시각',
    MODIFY COLUMN stored_url VARCHAR(500) NULL;

-- 이미 결과가 정해진 지원서는 마지막으로 바뀐 시각을 결과가 정해진 시각으로 본다
UPDATE career_applications SET decided_at = updated_at WHERE status IN ('ACCEPTED', 'REJECTED', 'TEST_FAILED');

CREATE INDEX idx_career_applications_resume_purge ON career_applications (status, decided_at);

-- 출제된 적성검사 문항: 한 번이라도 출제되면 보기·정답을 고치거나 지울 수 없다 (진행 중 채점과 지난 답안 보기가 바뀌지 않게)
ALTER TABLE aptitude_questions
    ADD COLUMN served BOOLEAN NOT NULL DEFAULT FALSE COMMENT '한 번이라도 출제됐는지';

UPDATE aptitude_questions q
SET q.served = TRUE
WHERE EXISTS (SELECT 1 FROM aptitude_attempts a WHERE FIND_IN_SET(q.question_id, a.question_ids) > 0);
