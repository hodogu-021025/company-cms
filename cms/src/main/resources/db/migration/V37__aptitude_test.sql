-- 채용 적성검사. 흐름: 이력서 제출(TEST_PENDING) → 적성검사 → 통과하면 접수(RECEIVED), 아니면 TEST_FAILED.
--  - 필수 문항은 모두 맞아야 통과, 선택 문항은 맞힌 만큼 가산점. 제한 시간 30분, 재응시 없음.
--  - 응시 기한은 공고 마감일 (상시 공고는 기한 없음). 같은 공고·같은 채용 기간(게시일)에는 한 번만 지원한다.

-- 지원 당시 공고의 기간. 옛 지원서는 비어 있다 (NULL 끼리는 유일 제약에 걸리지 않는다)
ALTER TABLE career_applications
    ADD COLUMN posting_posted_on DATE NULL AFTER posting_title,
    ADD COLUMN posting_deadline  DATE NULL AFTER posting_posted_on,
    ADD UNIQUE KEY uk_career_applications_once_per_period (applicant_user_id, posting_group, posting_id, posting_posted_on);

-- 문제 은행. posting_group 이 NULL 이면 모든 직군 공통. 보기는 줄바꿈으로 나눈다 (answer_index 는 0부터)
CREATE TABLE aptitude_questions (
    question_id   BIGINT        NOT NULL AUTO_INCREMENT,
    created_at    DATETIME(6)   NOT NULL,
    updated_at    DATETIME(6)   NOT NULL,
    posting_group VARCHAR(20)   NULL COMMENT 'NULL = 공통, develop | operate | business',
    required      BIT(1)        NOT NULL COMMENT '필수: 틀리면 불합격 / 선택: 맞히면 가산점',
    question      VARCHAR(1000) NOT NULL,
    choices       VARCHAR(2000) NOT NULL COMMENT '보기, 줄바꿈으로 구분',
    answer_index  INT           NOT NULL,
    points        INT           NOT NULL DEFAULT 1 COMMENT '선택 문항의 가산점',
    active        BIT(1)        NOT NULL DEFAULT b'1',
    sort_order    INT           NOT NULL DEFAULT 0,
    PRIMARY KEY (question_id),
    KEY idx_aptitude_questions_group (posting_group, active)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- 응시 기록. 지원서 하나에 한 번. 출제한 문항과 답은 쉼표 목록 ("12,7,3" / "12:1,7:0")
CREATE TABLE aptitude_attempts (
    attempt_id       BIGINT        NOT NULL AUTO_INCREMENT,
    created_at       DATETIME(6)   NOT NULL,
    updated_at       DATETIME(6)   NOT NULL,
    application_id   BIGINT        NOT NULL,
    question_ids     VARCHAR(1000) NOT NULL,
    answers          VARCHAR(2000) NULL,
    started_at       DATETIME(6)   NOT NULL,
    expires_at       DATETIME(6)   NOT NULL COMMENT '시작 + 30분 과 공고 마감 중 이른 쪽',
    submitted_at     DATETIME(6)   NULL,
    required_total   INT           NOT NULL DEFAULT 0,
    required_correct INT           NOT NULL DEFAULT 0,
    bonus_total      INT           NOT NULL DEFAULT 0,
    bonus_score      INT           NOT NULL DEFAULT 0,
    passed           BIT(1)        NULL,
    fail_reason      VARCHAR(20)   NULL COMMENT 'WRONG_REQUIRED | TIME_OVER',
    PRIMARY KEY (attempt_id),
    UNIQUE KEY uk_aptitude_attempts_application (application_id),
    KEY idx_aptitude_attempts_open (submitted_at, expires_at),
    CONSTRAINT fk_aptitude_attempts_application FOREIGN KEY (application_id) REFERENCES career_applications (application_id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- 샘플 문항 (관리자가 나중에 고치거나 늘린다). 직군마다 공통 + 자기 직군 문항이 나온다: 필수 3, 선택 5
INSERT INTO aptitude_questions (created_at, updated_at, posting_group, required, question, choices, answer_index, points, sort_order) VALUES
(NOW(6), NOW(6), NULL, b'1',
 '고객사 담당자가 급하다며 다른 고객사의 대시보드 데이터를 개인 메일로 보내 달라고 요청했습니다. 가장 알맞은 대응은?',
 '급한 요청이니 바로 보낸다\n팀장에게만 알리고 보낸다\n권한이 없는 데이터라 거절하고, 정식 요청 절차와 담당 부서를 안내한다\n일부만 가려서 보낸다', 2, 1, 1),
(NOW(6), NOW(6), NULL, b'1',
 '업무 중 회사 서버의 관리자 비밀번호를 우연히 알게 되었습니다. 가장 알맞은 행동은?',
 '나중에 필요할 수 있으니 메모해 둔다\n동료와 공유해 업무를 빠르게 한다\n보안 담당자에게 알리고 비밀번호 변경을 요청한다\n모른 척하고 넘어간다', 2, 1, 2),
(NOW(6), NOW(6), NULL, b'0',
 '다음 수열의 빈칸에 들어갈 수는? 2, 6, 12, 20, 30, (   )',
 '40\n42\n44\n36', 1, 1, 3),
(NOW(6), NOW(6), NULL, b'0',
 '어떤 서비스의 월 구독료가 20% 인상된 뒤 다시 20% 할인되었습니다. 처음 가격과 비교하면?',
 '처음과 같다\n4% 싸다\n4% 비싸다\n2% 싸다', 1, 1, 4),
(NOW(6), NOW(6), NULL, b'0',
 '모든 매니저는 교육을 이수했다. 일부 교육 이수자는 영어가 능통하다. 다음 중 반드시 참인 것은?',
 '모든 매니저는 영어가 능통하다\n일부 매니저는 영어가 능통하다\n영어가 능통한 사람은 모두 매니저다\n위의 어느 것도 반드시 참은 아니다', 3, 1, 5),
(NOW(6), NOW(6), 'develop', b'1',
 '운영 중인 서비스에서 개인정보가 담긴 테이블을 실수로 지웠다는 사실을 알게 되었습니다. 가장 먼저 할 일은?',
 '조용히 백업에서 복구하고 넘어간다\n즉시 팀에 알리고 장애 대응 절차에 따라 복구·영향 범위를 확인한다\n다음 배포 때 함께 고친다\n원인을 찾을 때까지 아무에게도 말하지 않는다', 1, 1, 10),
(NOW(6), NOW(6), 'develop', b'0',
 '배열이 이미 정렬되어 있을 때 특정 값을 찾는 데 가장 효율적인 방법의 시간 복잡도는?',
 'O(n)\nO(log n)\nO(n log n)\nO(1)', 1, 1, 11),
(NOW(6), NOW(6), 'develop', b'0',
 'HTTP 상태 코드 중 "요청은 올바르지만 권한이 없어 거절됨"을 뜻하는 것은?',
 '400\n401\n403\n404', 2, 1, 12),
(NOW(6), NOW(6), 'operate', b'1',
 '서비스 장애로 고객 문의가 몰리고 있습니다. 원인이 아직 확인되지 않았을 때 고객 안내로 가장 알맞은 것은?',
 '확인되지 않았으니 답하지 않는다\n곧 해결된다고 단정해 안내한다\n현재 확인 중인 사실과 다음 안내 시점을 투명하게 알린다\n고객 쪽 문제일 수 있다고 안내한다', 2, 1, 20),
(NOW(6), NOW(6), 'operate', b'0',
 '문의 100건 중 1시간 안에 답변한 것이 85건입니다. 목표가 90%라면 같은 규모에서 몇 건을 더 1시간 안에 답해야 할까요?',
 '3건\n5건\n10건\n15건', 1, 1, 21),
(NOW(6), NOW(6), 'operate', b'0',
 '같은 불만이 여러 고객에게서 반복될 때 가장 효과적인 대응은?',
 '건마다 따로 답한다\n원인을 정리해 관련 부서에 전달하고 안내 문구·FAQ 를 갖춘다\n반복 문의는 답하지 않는다\n고객에게 공지를 찾아보라고만 한다', 1, 1, 22),
(NOW(6), NOW(6), 'business', b'1',
 '계약을 따내기 위해 고객사 담당자가 개인적인 선물을 요구했습니다. 가장 알맞은 대응은?',
 '계약이 중요하니 요구를 들어준다\n회사 규정상 받을 수 없음을 정중히 밝히고 윤리 담당 부서에 공유한다\n작은 선물이면 괜찮다\n다른 영업 담당자에게 넘긴다', 1, 1, 30),
(NOW(6), NOW(6), 'business', b'0',
 '연 구독료 1,200만 원인 고객이 10% 할인을 요구합니다. 할인 대신 계약 기간을 2년으로 늘리면 2년 동안 받는 금액은 할인 1년 계약보다 얼마 많을까요?',
 '1,200만 원\n1,320만 원\n1,080만 원\n2,400만 원', 1, 1, 31),
(NOW(6), NOW(6), 'business', b'0',
 '신규 제휴 제안서의 첫 장에 가장 먼저 담아야 할 것은?',
 '회사 연혁\n상대에게 주는 핵심 가치와 기대 효과\n가격표\n팀원 소개', 1, 1, 32);
