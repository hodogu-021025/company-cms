-- 부서 목록. 사용자의 부서(users.department)는 문자열로 유지하되 이 표의 이름과 맞춘다.
-- 이름을 바꾸면 사용자 문자열도 함께 바뀌고, 사람이 남아 있는 부서는 지울 수 없다.
-- 기존 사용자에 적힌 부서 이름은 그대로 부서로 옮겨 놓는다.
CREATE TABLE departments (
    department_id BIGINT      NOT NULL AUTO_INCREMENT,
    created_at    DATETIME(6) NOT NULL,
    updated_at    DATETIME(6) NOT NULL,
    name          VARCHAR(50) NOT NULL,
    PRIMARY KEY (department_id),
    UNIQUE KEY uk_departments_name (name)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

INSERT INTO departments (created_at, updated_at, name)
SELECT NOW(6), NOW(6), department FROM users
WHERE department IS NOT NULL AND department <> ''
GROUP BY department;
