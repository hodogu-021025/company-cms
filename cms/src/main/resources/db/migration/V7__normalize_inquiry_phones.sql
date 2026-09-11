-- 문의 연락처(inquiries.phone)도 회원 전화번호(V6)와 같은 표준 형식("010-1234-5678")으로 일괄 정리한다.
-- 앞으로 들어오는 값은 InquiryService 가 PhoneNumberFormatter 로 맞추므로 이 SQL 은 옛 데이터용 1회성이다.

UPDATE inquiries
SET phone = REGEXP_REPLACE(phone, '[^0-9]', '')
WHERE phone IS NOT NULL;

UPDATE inquiries
SET phone = CONCAT(SUBSTRING(phone, 1, 3), '-', SUBSTRING(phone, 4, 4), '-', SUBSTRING(phone, 8, 4))
WHERE phone IS NOT NULL AND CHAR_LENGTH(phone) = 11;

UPDATE inquiries
SET phone = CASE
    WHEN phone LIKE '02%' THEN CONCAT('02-', SUBSTRING(phone, 3, 4), '-', SUBSTRING(phone, 7, 4))
    ELSE CONCAT(SUBSTRING(phone, 1, 3), '-', SUBSTRING(phone, 4, 3), '-', SUBSTRING(phone, 7, 4))
END
WHERE phone IS NOT NULL AND CHAR_LENGTH(phone) = 10;

UPDATE inquiries
SET phone = CONCAT('02-', SUBSTRING(phone, 3, 3), '-', SUBSTRING(phone, 6, 4))
WHERE phone IS NOT NULL AND CHAR_LENGTH(phone) = 9 AND phone LIKE '02%';

UPDATE inquiries
SET phone = CONCAT(SUBSTRING(phone, 1, 4), '-', SUBSTRING(phone, 5, 4))
WHERE phone IS NOT NULL AND CHAR_LENGTH(phone) = 8;

UPDATE inquiries
SET phone = NULL
WHERE phone = '';
