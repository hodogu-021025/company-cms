-- 게시글의 옛 카테고리 인덱스 정리.
-- V30 이 (category_id, status, is_pinned, post_id) 인덱스를 만들었지만, category_id 하나짜리 옛 인덱스가 남아 있으면
-- 옵티마이저가 그쪽을 고르는 경우가 있다 (커서 목록에서 확인). 옛 인덱스는 Flyway 도입 전 Hibernate 가 만든 것이라
-- 이름이 DB 마다 달라(FK…, idx_posts_category) 열 구성으로 찾아 지운다. 새 인덱스가 category_id 로 시작하므로
-- FK(fk_posts_category)는 그대로 유지된다. 없으면 아무것도 하지 않는다 (다시 돌려도 안전).

DELIMITER $$

CREATE PROCEDURE v31_drop_single_column_index(IN t VARCHAR(64), IN col VARCHAR(64), IN keep VARCHAR(64))
BEGIN
    DECLARE idx VARCHAR(64);
    -- col 하나만으로 된 인덱스 중 keep 이 아닌 것
    SELECT s.index_name INTO idx
    FROM information_schema.statistics s
    WHERE s.table_schema = DATABASE() AND s.table_name = t AND s.index_name <> keep AND s.index_name <> 'PRIMARY'
    GROUP BY s.index_name
    HAVING COUNT(*) = 1 AND MAX(s.column_name) = col
    LIMIT 1;
    IF idx IS NOT NULL THEN
        SET @v31_ddl = CONCAT('ALTER TABLE ', t, ' DROP INDEX ', idx);
        PREPARE v31_stmt FROM @v31_ddl;
        EXECUTE v31_stmt;
        DEALLOCATE PREPARE v31_stmt;
    END IF;
END$$

DELIMITER ;

CALL v31_drop_single_column_index('posts', 'category_id', 'idx_posts_list');

DROP PROCEDURE v31_drop_single_column_index;
