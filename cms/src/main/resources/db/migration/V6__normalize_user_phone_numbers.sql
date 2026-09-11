-- 기존 회원 전화번호를 저장 표준 형식(하이픈 포함, 예: 010-1234-5678)으로 일괄 정리한다.
-- 앞으로 들어오는 값은 애플리케이션(PhoneNumberFormatter)이 같은 규칙으로 맞추므로 이 SQL 은 옛 데이터용 1회성이다.

-- 1) 숫자만 남긴다 ("010-1234-5678", "010 1234 5678" → "01012345678")
UPDATE users
SET phone_number = REGEXP_REPLACE(phone_number, '[^0-9]', '')
WHERE phone_number IS NOT NULL;

-- 2) 자릿수·앞자리에 따라 하이픈을 넣는다
UPDATE users
SET phone_number = CONCAT(SUBSTRING(phone_number, 1, 3), '-', SUBSTRING(phone_number, 4, 4), '-', SUBSTRING(phone_number, 8, 4))
WHERE phone_number IS NOT NULL AND CHAR_LENGTH(phone_number) = 11;

UPDATE users
SET phone_number = CASE
    WHEN phone_number LIKE '02%' THEN CONCAT('02-', SUBSTRING(phone_number, 3, 4), '-', SUBSTRING(phone_number, 7, 4))
    ELSE CONCAT(SUBSTRING(phone_number, 1, 3), '-', SUBSTRING(phone_number, 4, 3), '-', SUBSTRING(phone_number, 7, 4))
END
WHERE phone_number IS NOT NULL AND CHAR_LENGTH(phone_number) = 10;

UPDATE users
SET phone_number = CONCAT('02-', SUBSTRING(phone_number, 3, 3), '-', SUBSTRING(phone_number, 6, 4))
WHERE phone_number IS NOT NULL AND CHAR_LENGTH(phone_number) = 9 AND phone_number LIKE '02%';

UPDATE users
SET phone_number = CONCAT(SUBSTRING(phone_number, 1, 4), '-', SUBSTRING(phone_number, 5, 4))
WHERE phone_number IS NOT NULL AND CHAR_LENGTH(phone_number) = 8;

-- 3) 빈 문자열만 남은 값(원래 숫자가 없던 것)은 NULL 로
UPDATE users
SET phone_number = NULL
WHERE phone_number = '';
