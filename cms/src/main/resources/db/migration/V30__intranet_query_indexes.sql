-- 인트라넷 조회 경로의 인덱스 보강 (쿼리 조건·정렬과 인덱스가 맞지 않던 곳).
--
-- MySQL 의 DDL 은 트랜잭션이 아니라, 중간에 실패하면 앞의 문장은 이미 적용된 채 남는다. 그래서 인덱스가 있는지 보고
-- 없을 때만 만들고, 있을 때만 지우는 프로시저로 감싼다 (다시 돌려도 안전하다). 프로시저는 끝에서 지운다.
-- 참고: 운영 DB 는 Flyway 도입 전 Hibernate 가 만든 스키마가 바탕이라 V1 에 적힌 인덱스 이름(idx_posts_category 등)이
-- 실제로는 없을 수 있다. 그런 옛 인덱스는 건드리지 않는다.

DELIMITER $$

CREATE PROCEDURE v30_add_index(IN t VARCHAR(64), IN idx VARCHAR(64), IN cols VARCHAR(255))
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.statistics
                   WHERE table_schema = DATABASE() AND table_name = t AND index_name = idx) THEN
        SET @v30_ddl = CONCAT('CREATE INDEX ', idx, ' ON ', t, ' (', cols, ')');
        PREPARE v30_stmt FROM @v30_ddl;
        EXECUTE v30_stmt;
        DEALLOCATE PREPARE v30_stmt;
    END IF;
END$$

CREATE PROCEDURE v30_drop_index(IN t VARCHAR(64), IN idx VARCHAR(64))
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.statistics
               WHERE table_schema = DATABASE() AND table_name = t AND index_name = idx) THEN
        SET @v30_ddl = CONCAT('ALTER TABLE ', t, ' DROP INDEX ', idx);
        PREPARE v30_stmt FROM @v30_ddl;
        EXECUTE v30_stmt;
        DEALLOCATE PREPARE v30_stmt;
    END IF;
END$$

DELIMITER ;

-- 1) 안 읽은 메시지 집계: room_id = ? AND message_id > (내 읽음 위치) AND deleted_at IS NULL [AND notice_post_id IS (NOT) NULL].
--    기존 (room_id, message_id) 인덱스는 deleted_at·notice_post_id 가 없어 후보 행마다 본 테이블을 찾아갔다.
--    공지 방은 전원이 참여하고 계속 커지므로 폴링마다 그 비용이 늘어난다. 네 열을 모두 담아 인덱스만으로 끝낸다.
--    앞 두 열이 같아 메시지 창(findLatest/findAfter/findBefore)과 FK(fk_chat_messages_room)도 그대로 이 인덱스를 쓴다.
--    새 인덱스를 먼저 만들고 옛것을 지운다 (FK 가 인덱스 없이 남는 순간이 없게).
CALL v30_add_index('chat_messages', 'idx_chat_messages_room_unread', 'room_id, message_id, deleted_at, notice_post_id');
CALL v30_drop_index('chat_messages', 'idx_chat_messages_room');

-- 2) 공지 수정·삭제 때 공지 방의 알림 메시지를 찾는 조회 (findAllByNoticePostId). 인덱스가 없어 전체를 훑었다.
CALL v30_add_index('chat_messages', 'idx_chat_messages_notice_post', 'notice_post_id');

-- 3) 게시글 목록: category_id, status, is_pinned 로 거르고 post_id 로 커서·정렬한다.
--    기존 category_id 하나짜리 인덱스로는 status·is_pinned 를 행마다 걸러 낸 뒤 정렬(filesort)했다.
--    옛 인덱스는 FK 가 붙어 있고 이름이 DB 마다 달라 그대로 둔다 (겹치지만 해는 없다).
CALL v30_add_index('posts', 'idx_posts_list', 'category_id, status, is_pinned, post_id');

-- 4) 휴가 달력: start_date <= :to AND end_date >= :from (사용자·상태 조건은 OR 안에 있어 기존 인덱스를 못 쓴다).
--    한 달 창에서는 end_date >= :from 이 지난 기록 대부분을 걸러 내므로 end_date 를 앞에 둔다.
CALL v30_add_index('leave_requests', 'idx_leave_end_start', 'end_date, start_date');

-- 5) 공지 방 조회 (findFirstByType). 1:1 방이 늘수록 표가 커진다.
CALL v30_add_index('chat_rooms', 'idx_chat_rooms_type', 'type');

DROP PROCEDURE v30_add_index;
DROP PROCEDURE v30_drop_index;
