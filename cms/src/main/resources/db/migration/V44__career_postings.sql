-- 채용공고를 DB 로 옮긴다. 지금까지는 프론트 데이터(careerPostings.ts)와 서버 사본(careers/postings.json)에 나뉘어 있어
-- 화면에서 고칠 수 없었다. 이제 인트라넷 "공고 관리"에서 팀장(자기 부서 직군)과 관리자(전부)가 만들고 고치고 지운다.
--  - (posting_group, slug) 가 공고의 주소(/careers/develop/backend-engineer)이자 지원서·적성검사 문항이 가리키는 키라 바꾸지 않는다
--  - 주요 업무·자격 요건·우대 사항은 줄마다 한 항목 (줄바꿈으로 구분)
--  - deadline 이 NULL 이면 상시 채용
CREATE TABLE career_postings (
    posting_pk       BIGINT        NOT NULL AUTO_INCREMENT,
    created_at       DATETIME(6)   NOT NULL,
    updated_at       DATETIME(6)   NOT NULL,
    posting_group    VARCHAR(20)   NOT NULL COMMENT 'develop | operate | business',
    slug             VARCHAR(80)   NOT NULL COMMENT '주소에 쓰는 공고 id (backend-engineer 등)',
    title            VARCHAR(150)  NOT NULL,
    team             VARCHAR(50)   NOT NULL,
    employment_type  VARCHAR(10)   NOT NULL COMMENT '정규직 | 계약직 | 인턴',
    experience       VARCHAR(100)  NOT NULL,
    location         VARCHAR(100)  NOT NULL,
    posted_on        DATE          NOT NULL,
    deadline         DATE          NULL,
    responsibilities TEXT          NOT NULL,
    requirements     TEXT          NOT NULL,
    preferred        TEXT          NOT NULL,
    sort_order       INT           NOT NULL DEFAULT 0,
    PRIMARY KEY (posting_pk),
    UNIQUE KEY uk_career_postings_group_slug (posting_group, slug)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- 지금까지의 공고 7개를 그대로 옮긴다
INSERT INTO career_postings (created_at, updated_at, posting_group, slug, title, team, employment_type, experience, location, posted_on, deadline,
                             responsibilities, requirements, preferred, sort_order) VALUES
(NOW(6), NOW(6), 'develop', 'backend-engineer', '백엔드 개발자 (Spring Boot)', '플랫폼개발팀', '정규직', '경력 3년 이상', '서울 강남 | 주 2회 재택', '2026-09-01', NULL,
 'Spring Boot 기반 데이터 수집·질의 API 와 구독·결제·권한 서비스 설계·개발·운영
MySQL 스키마 설계와 Flyway 마이그레이션, 대량 조회 쿼리 튜닝
SSE 기반 실시간 지표 갱신과 자동 리포트 발송(이메일·슬랙) 파이프라인 개선
테스트 자동화와 CI/CD 파이프라인, 배포 안정성 개선',
 'Java/Kotlin 과 Spring 으로 서비스를 운영해 본 경험 3년 이상
관계형 DB 설계와 인덱스·쿼리 튜닝 경험
REST API 설계와 인증·인가(JWT, 권한 모델) 구현 경험
코드 리뷰와 테스트 작성을 당연하게 여기는 분',
 'Docker·클라우드(Oracle Cloud, AWS 등) 운영 경험
SaaS 구독·결제 도메인 또는 멀티테넌트 설계 경험
대용량 트래픽, 실시간 알림, 외부 API 연동 경험', 10),
(NOW(6), NOW(6), 'develop', 'frontend-engineer', '프론트엔드 개발자 (React)', '플랫폼개발팀', '정규직', '경력 2년 이상', '서울 강남 | 주 2회 재택', '2026-09-08', '2026-10-31',
 'React 19 + TypeScript + Vite 기반 대시보드·자연어 질의응답·리포트 화면 개발
실시간으로 갱신되는 차트와 이상치 알림 UI, 다크 모드·반응형 공통 컴포넌트 설계
Vitest·Testing Library 로 화면 테스트 작성
디자이너·백엔드와 협업해 기능을 끝까지 배포',
 'React 로 서비스를 만들어 본 경험 2년 이상
TypeScript 와 최신 브라우저 API 에 익숙한 분
상태 관리·데이터 패칭·렌더링 성능을 다뤄 본 경험',
 '차트·데이터 시각화 라이브러리 사용 경험
실시간 UI(SSE, WebSocket) 구현 경험
디자인 시스템 구축 또는 웹 접근성 개선 경험', 20),
(NOW(6), NOW(6), 'develop', 'data-engineer-intern', '데이터 엔지니어 인턴', '데이터팀', '인턴', '신입 (6개월, 정규직 전환 검토)', '서울 강남', '2026-09-15', '2026-10-15',
 '데이터 소스 연결(DB·스프레드시트·SaaS API) 커넥터 개발 보조
수집 파이프라인 모니터링과 데이터 품질 점검, 이상치 감지 규칙 검증
SQL 로 지표를 뽑아 대시보드와 자동 리포트에 반영, 문서화',
 'SQL 기본 문법을 알고 Python 으로 간단한 스크립트를 짤 수 있는 분
데이터로 문제를 설명하는 것을 좋아하는 분
6개월 이상 주 5일 근무 가능',
 '통계·데이터 분석 관련 전공 또는 프로젝트 경험
Git 사용 경험
REST API 를 다뤄 본 경험', 30),
(NOW(6), NOW(6), 'operate', 'service-operations-manager', '서비스 운영 매니저', '운영팀', '정규직', '경력 2년 이상', '서울 강남', '2026-09-03', NULL,
 '가동률·응답 속도·리포트 발송 성공률 등 운영 지표 관리와 SLA(99.9%) 준수
장애·지연 대응 절차 운영과 고객사 공지, 사후 리포트 작성
신규 고객사 온보딩(데이터 연결·권한 설정)과 플랜 변경·환불 처리
개발팀에 운영 요구사항 전달과 배포 검수',
 'SaaS 또는 IT 서비스 운영 경력 2년 이상
여러 부서와 조율하며 일정을 지켜 본 경험
스프레드시트·문서 도구로 현황을 정리하는 데 능숙한 분',
 '구독형 서비스 운영 경험
간단한 SQL 로 데이터를 확인할 수 있는 분
장애 대응 절차를 만들어 본 경험', 40),
(NOW(6), NOW(6), 'operate', 'customer-support', '고객지원 담당자', '고객지원팀', '정규직', '신입·경력', '서울 강남', '2026-09-10', '2026-11-15',
 '문의 게시판·이메일·전화로 오는 데이터 연결·리포트·요금제 문의 응대
FAQ 와 STAR ChatBot 답변 규칙 관리
문의 유형 통계를 정리해 운영·개발팀에 공유, 제품 개선 제안',
 '정확하고 친절한 글쓰기·말하기
문의를 끝까지 책임지고 처리하는 태도
주 5일 (09:00~18:00) 근무 가능',
 '고객지원·CS 경험 1년 이상
SaaS 제품 사용 또는 지원 경험
대시보드·리포트 도구에 익숙한 분', 50),
(NOW(6), NOW(6), 'business', 'b2b-sales-manager', 'B2B 영업 매니저 (SaaS)', '사업개발팀', '정규직', '경력 3년 이상', '서울 강남 | 외근 있음', '2026-09-05', NULL,
 '기업 고객 발굴과 데모·제안서 작성, 도입 효과(업무 시간 절감) 산정
PRO·SUPER 플랜 견적·계약 협의와 갱신·확장 관리
운영팀과 협업해 온보딩과 도입 후 만족도 관리
분기 매출 목표 수립과 파이프라인 관리',
 'B2B SaaS 또는 IT 솔루션 영업 경력 3년 이상
제안서·발표 자료를 스스로 만들 수 있는 분
고객 요구를 정리해 내부에 전달하는 커뮤니케이션 능력',
 '데이터·분석 도구 시장 이해
CRM 도구 사용 경험
구독형 서비스의 갱신·확장 영업 경험', 60),
(NOW(6), NOW(6), 'business', 'partnership-marketing', '제휴·마케팅 담당자', '사업개발팀', '정규직', '경력 2년 이상', '서울 강남', '2026-09-12', '2026-10-20',
 '클라우드·데이터 도구·SaaS 마켓플레이스 파트너 제휴 발굴과 협약 관리
온라인 캠페인·웨비나 기획·집행·성과 분석
랜딩 페이지·도입 사례·콘텐츠 제작 협업',
 '마케팅 또는 제휴 업무 경력 2년 이상
캠페인 성과를 숫자로 관리해 본 경험
간결한 카피와 문서를 쓸 수 있는 분',
 'B2B SaaS 마케팅 경험
디자인 도구(Figma 등) 기본 활용
웨비나·이벤트 운영 경험', 70);
