-- 로그인 유지 토큰(refresh token) 기록. JWT 는 서명만으로는 폐기할 수 없어, 발급한 토큰을 여기 남겨
-- 로그아웃·비밀번호 변경·잠금 때 폐기하고, 한 번 쓴 토큰이 다시 오면(탈취 의심) 그 계열 전체를 폐기한다.
--  family_id  : 한 번의 로그인에서 이어지는 토큰들의 묶음 (갱신할 때마다 새 토큰이 같은 계열로 이어진다)
--  token_hash : 토큰 번호(jti)의 SHA-256. 번호 자체는 저장하지 않는다
--  used_at    : 갱신에 한 번 쓰여 다음 토큰으로 바뀐 시각 (다시 오면 재사용)
--  revoked_at : 폐기된 시각 (로그아웃·비밀번호 변경·잠금·재사용 탐지)
-- 사용자 계정이 지워지면 함께 지운다. 만료된 행은 매일 예약 작업이 지운다.
CREATE TABLE refresh_tokens (
    refresh_token_id BIGINT      NOT NULL AUTO_INCREMENT,
    user_id          BIGINT      NOT NULL,
    family_id        CHAR(36)    NOT NULL,
    token_hash       CHAR(64)    NOT NULL,
    persistent       BIT(1)      NOT NULL,
    issued_at        DATETIME(6) NOT NULL,
    expires_at       DATETIME(6) NOT NULL,
    used_at          DATETIME(6) NULL,
    revoked_at       DATETIME(6) NULL,
    PRIMARY KEY (refresh_token_id),
    UNIQUE KEY uk_refresh_token_hash (token_hash),
    KEY idx_refresh_token_family (family_id),
    KEY idx_refresh_token_user (user_id),
    KEY idx_refresh_token_expires (expires_at),
    CONSTRAINT fk_refresh_token_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
