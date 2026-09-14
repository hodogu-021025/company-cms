-- 사내 채팅의 전체 방 이름을 "공지" 로 바꾼다 (관리자만 글을 쓰는 공지 채널이라 이름을 역할에 맞춘다)
UPDATE chat_rooms SET name = '공지' WHERE type = 'COMPANY' AND name = '전체';
