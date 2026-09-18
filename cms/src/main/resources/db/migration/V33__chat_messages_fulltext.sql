-- 사내 채팅 검색용 전문(FULLTEXT) 인덱스. 지금까지는 LIKE '%단어%' 라 방의 메시지를 전부 읽어 비교했다.
-- ngram 파서(기본 2글자 단위)라 한국어도 형태소 분석 없이 부분 일치로 찾는다. 한글·숫자 두 글자 이상 검색어만 이 인덱스를 쓰고
-- 나머지(한 글자, 영문)는 서비스가 LIKE 로 되돌아간다 (MessengerService.fulltextQuery 참고).
-- V30 과 같은 방식으로 있으면 만들지 않는다 (MySQL DDL 은 트랜잭션이 아니라 다시 돌려도 안전해야 한다).

DELIMITER $$

CREATE PROCEDURE v33_add_fulltext()
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.statistics
                   WHERE table_schema = DATABASE() AND table_name = 'chat_messages' AND index_name = 'ft_chat_messages_content') THEN
        ALTER TABLE chat_messages ADD FULLTEXT INDEX ft_chat_messages_content (content) WITH PARSER ngram;
    END IF;
END$$

DELIMITER ;

CALL v33_add_fulltext();

DROP PROCEDURE v33_add_fulltext;
