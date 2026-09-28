-- 적성검사 문항을 직군 안의 특정 공고에도 붙일 수 있다.
-- posting_id 가 NULL 이면 그 직군 공통(직군의 모든 공고에 출제), 값이 있으면 그 공고 지원자에게만 출제한다.
-- posting_group 이 NULL 인 문항(모든 직군 공통)은 posting_id 도 NULL 이다. 값은 careers/postings.json 의 id.
ALTER TABLE aptitude_questions
    ADD COLUMN posting_id VARCHAR(80) NULL COMMENT 'NULL = 직군 공통, 아니면 공고 id' AFTER posting_group;

ALTER TABLE aptitude_questions
    DROP INDEX idx_aptitude_questions_group,
    ADD INDEX idx_aptitude_questions_group (posting_group, posting_id, active);
