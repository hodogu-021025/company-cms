-- 사내 채팅(직원·관리자 전용).
--  chat_rooms         : 대화방. COMPANY(전체 방, 하나) / DIRECT(1:1). 1:1 방은 두 사람 id 를 "작은:큰" 으로 적은
--                       direct_key 로 중복을 막는다.
--  chat_room_members  : 방 참여자와 각자 마지막으로 읽은 메시지(안 읽은 수 계산용). 전체 방은 처음 목록을 볼 때 자동 참여.
--  chat_messages      : 메시지. 보낸 사람 계정이 삭제돼도 메시지는 남기고(sender_id NULL) 이름만 sender_name 으로 보여준다.
CREATE TABLE chat_rooms (
    room_id    BIGINT       NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6)  NOT NULL,
    updated_at DATETIME(6)  NOT NULL,
    type       VARCHAR(20)  NOT NULL,
    name       VARCHAR(100) NULL,
    direct_key VARCHAR(50)  NULL,
    PRIMARY KEY (room_id),
    UNIQUE KEY uk_chat_rooms_direct_key (direct_key)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE chat_room_members (
    room_id              BIGINT      NOT NULL,
    user_id              BIGINT      NOT NULL,
    last_read_message_id BIGINT      NULL,
    joined_at            DATETIME(6) NOT NULL,
    PRIMARY KEY (room_id, user_id),
    KEY idx_chat_room_members_user (user_id),
    CONSTRAINT fk_chat_room_members_room FOREIGN KEY (room_id) REFERENCES chat_rooms (room_id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_room_members_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE chat_messages (
    message_id  BIGINT        NOT NULL AUTO_INCREMENT,
    created_at  DATETIME(6)   NOT NULL,
    updated_at  DATETIME(6)   NOT NULL,
    room_id     BIGINT        NOT NULL,
    sender_id   BIGINT        NULL,
    sender_name VARCHAR(50)   NOT NULL,
    content     VARCHAR(2000) NOT NULL,
    PRIMARY KEY (message_id),
    KEY idx_chat_messages_room (room_id, message_id),
    CONSTRAINT fk_chat_messages_room FOREIGN KEY (room_id) REFERENCES chat_rooms (room_id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_messages_sender FOREIGN KEY (sender_id) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- 전체 방은 하나뿐이고 처음부터 있다
INSERT INTO chat_rooms (created_at, updated_at, type, name, direct_key) VALUES (NOW(6), NOW(6), 'COMPANY', '전체', NULL);
