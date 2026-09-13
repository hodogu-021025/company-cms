-- 글의 세부 카테고리(말머리). 공지사항 글: NOTICE / IMPORTANT / EVENT, 게시판 글: GENERAL / ANONYMOUS.
ALTER TABLE posts ADD COLUMN tag VARCHAR(20) NOT NULL DEFAULT 'GENERAL' AFTER title;

-- 이미 있는 공지사항 글은 기본 말머리 "공지"로, 나머지는 "일반게시판"으로 둔다
UPDATE posts p
JOIN categories c ON c.category_id = p.category_id
SET p.tag = 'NOTICE'
WHERE c.slug = 'notice';
