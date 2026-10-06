-- 이메일 인증을 마친 시각. 가입·이메일 변경·비밀번호 재설정에서 그 주소로 받은 인증코드를 맞히면 남는다.
-- 계정 관리 화면이 아이디 옆에 인증 표시를 한다. 인증 기록이 없으면 NULL
ALTER TABLE users ADD COLUMN email_verified_at DATETIME(6) NULL COMMENT '이메일 인증 시각 (없으면 NULL)';

-- 가입 때 이메일 인증이 필수가 된 뒤(V29 적용 시각)에 가입한 계정은 가입하면서 인증을 마쳤다.
-- 그 전에 만든 계정과 시스템 계정(@local.dev)은 인증 기록이 없어 비워 둔다
UPDATE users
SET email_verified_at = created_at
WHERE email NOT LIKE '%@local.dev'
  AND created_at >= (SELECT installed_on FROM flyway_schema_history WHERE version = '29' AND success = 1);
