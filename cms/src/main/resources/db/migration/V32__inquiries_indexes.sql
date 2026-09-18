-- 문의(inquiries) 조회 경로의 인덱스. 지금까지 assigned_user_id·submitted_by_user_id 뿐이라 아래 조회가 표 전체를 훑고 정렬했다.
-- V30 과 같은 방식: 있으면 만들지 않는다 (MySQL DDL 은 트랜잭션이 아니라 다시 돌려도 안전해야 한다).

DELIMITER $$

CREATE PROCEDURE v32_add_index(IN t VARCHAR(64), IN idx VARCHAR(64), IN cols VARCHAR(255))
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.statistics
                   WHERE table_schema = DATABASE() AND table_name = t AND index_name = idx) THEN
        SET @v32_ddl = CONCAT('CREATE INDEX ', idx, ' ON ', t, ' (', cols, ')');
        PREPARE v32_stmt FROM @v32_ddl;
        EXECUTE v32_stmt;
        DEALLOCATE PREPARE v32_stmt;
    END IF;
END$$

DELIMITER ;

-- 1) 관리자 문의 목록: status = ? ORDER BY created_at DESC (페이지). 상태별 최신순을 인덱스 순서 그대로 읽는다.
CALL v32_add_index('inquiries', 'idx_inquiries_status_created', 'status, created_at');

-- 2) 전체 목록 ORDER BY created_at DESC, 대시보드의 일별 접수 건수(created_at >= ? GROUP BY DATE(created_at)).
CALL v32_add_index('inquiries', 'idx_inquiries_created', 'created_at');

-- 3) My 문의: submitted_by_user_id = ? OR (submitted_by_user_id IS NULL AND email = ?). OR 의 양쪽에 인덱스가 있어야
--    옵티마이저가 둘을 합쳐(index merge) 읽는다. 로그인 필수 이전의 옛 문의를 이메일로 찾는 쪽이다.
CALL v32_add_index('inquiries', 'idx_inquiries_email', 'email');

DROP PROCEDURE v32_add_index;
