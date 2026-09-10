// BACKEND 쇼케이스의 ▷(실행) 버튼을 누르면 뜨는 설명 창 내용.
// 각 기술로 이 프로젝트에서 실제 구현한 기능을 항목별로 적는다. (코드는 보여주지 않는다)

export interface TechFeature {
  title: string;
  desc: string;
}

export interface TechStory {
  // 상단바에 표시: 주로 쓰인 패키지/파일
  context: string;
  // 한 문단 요약
  summary: string;
  // 구현한 기능들
  features: TechFeature[];
}

export const BACKEND_FEATURES: Record<string, TechStory> = {
  "Spring Boot": {
    context: "cms · domain/{user, post, inquiry, log, stats}",
    summary:
      "REST API 서버의 뼈대입니다. 컨트롤러 → 서비스 → 리포지토리 3계층을 도메인별 패키지로 나누고, 입력 검증·예외 처리·설정 분리를 한 곳에서 통일했습니다.",
    features: [
      { title: "문의(Inquiry) 시스템", desc: "문의 등록(JSON + 첨부파일 multipart), 공개 목록·상세(비회원은 개인정보 '비공개' 마스킹), 작성자 수정·삭제, 관리자 삭제, 직원 답변 등록과 자동 처리완료 전환, My 문의(제출 계정 기준) 조회." },
      { title: "게시판·공지", desc: "카테고리별 접근 등급(PUBLIC / EMPLOYEE / ADMIN)에 따른 열람 제한, 임시저장(발행 전 글), 첨부파일 업로드·다운로드, 홈 화면 최신 공지 3건 노출." },
      { title: "회원·구독", desc: "회원가입(아이디·이름·전화·이메일), 내 정보 수정, 비밀번호 변경, 구독 플랜(FREE / LITE / PRO / SUPER)과 월간·연간 결제 주기 변경." },
      { title: "관리자 기능", desc: "직원·관리자 계정 생성, 역할 부여·회수, 잠긴 계정 해제, 방문자·문의 통계 대시보드." },
      { title: "방문자 통계", desc: "모든 요청을 @Async 로 접근 로그에 기록하고(응답 지연 없음), 최근 30일 고유 IP 방문자 수와 일별 문의 건수를 집계." },
      { title: "파일 저장 서비스", desc: "파일당 20MB 제한, 확장자 화이트리스트, UUID 파일명으로 로컬 볼륨에 저장하고 다운로드는 권한 검사를 거친 API 로만 스트리밍." },
      { title: "설정 프로필 분리", desc: "local(개발자 PC 비밀값 파일) / prod(환경변수만) / test(별도 DB) 프로필. 같은 코드가 노트북·데스크톱·운영 서버에서 설정만 바꿔 동작." },
      { title: "입력 검증과 예외 처리", desc: "Bean Validation(@Valid)으로 요청 검증, 전역 예외 처리기가 잘못된 요청 400 · 인증 실패 401 · 권한 없음 403 을 일관된 JSON 으로 응답." },
    ],
  },
  "Spring Data JPA": {
    context: "cms · domain/*/entity, domain/*/repository",
    summary:
      "관계형 스키마를 엔티티로 매핑하고, 화면마다 필요한 연관을 한 번의 쿼리로 가져오도록 조회를 설계했습니다.",
    features: [
      { title: "엔티티 설계", desc: "users · roles(N:M, user_roles) · categories · posts · post_attachments · inquiries · inquiry_answers · inquiry_attachments · access_logs 9개 테이블. 공통 생성·수정 시각은 BaseTimeEntity 로 자동 기록." },
      { title: "N+1 방지", desc: "게시글 상세는 작성자·카테고리·첨부를 fetch join 으로 한 번에, 문의 목록은 담당 직원을 함께 조회. 컬렉션 두 개를 동시에 fetch 할 수 없는 제약은 Hibernate.initialize 로 우회." },
      { title: "My 문의 조회", desc: "로그인 계정으로 제출한 문의를 기준으로 하되, 계정 연결 없이 남긴 옛 문의는 이메일로 이어 붙여 누락 없이 보여줌." },
      { title: "파생 쿼리와 JPQL", desc: "existsByUsername / existsByEmail 같은 메서드 이름 기반 쿼리와 상태 필터(대기중 / 처리완료), 최신순 정렬 JPQL 을 용도별로 분리." },
      { title: "소프트 삭제", desc: "게시글은 deletedAt 을 채우는 방식으로 숨겨 실수 삭제를 되돌릴 수 있게 하고, 모든 조회 쿼리가 삭제 글을 제외." },
      { title: "스키마 검증", desc: "ddl-auto: validate — Hibernate 는 엔티티와 실제 테이블이 어긋나면 기동을 막기만 하고, 스키마 변경은 전부 Flyway 로." },
    ],
  },
  "Spring Security": {
    context: "cms · common/security, common/security/jwt",
    summary:
      "회원 · 직원 · 관리자 3단계 역할을 URL 과 서비스 계층 양쪽에서 검사하는 무상태(STATELESS) 보안 구성입니다.",
    features: [
      { title: "역할 기반 접근 제어", desc: "URL 매처로 /api/admin/** 은 관리자만, My 문의·내 글은 로그인 필요, 목록·상세는 공개. 좁은 경로를 넓은 permitAll 보다 먼저 두는 순서 규칙." },
      { title: "서비스 계층 2중 검사", desc: "URL 만 믿지 않고 서비스에서 다시 확인 — 답변은 직원만, 문의 삭제는 소유자 또는 관리자만, 첨부 다운로드는 소유자·직원만 (AccessDeniedException)." },
      { title: "JWT 인증 필터", desc: "세션 없이 매 요청 Authorization 헤더의 토큰을 검증해 인증 컨텍스트를 만들고, 잠금 상태·비밀번호 변경 시각을 캐시에서 확인해 오래된 토큰을 거부." },
      { title: "비밀번호 보관", desc: "BCrypt 해시로만 저장, 변경 시 현재 비밀번호 확인 + 8자 이상 규칙." },
      { title: "CORS", desc: "개발용 사설 IP 패턴(192.168.*.*)은 로컬에서만, 운영은 실제 도메인 하나만 허용." },
      { title: "로그인 실패 기록", desc: "실패 횟수를 기록해 두었고, 자동 잠금은 사용자가 스스로 풀 수 있는 이메일 인증이 들어올 때 붙일 예정. 관리자 수동 잠금해제 API 는 유지." },
    ],
  },
  "JSON Web Token": {
    context: "cms · domain/user/service/AuthService, AuthController",
    summary:
      "짧은 액세스 토큰과 브라우저가 숨겨 보관하는 리프레시 쿠키를 조합해, 편의성과 탈취 대응을 함께 챙긴 인증 흐름입니다.",
    features: [
      { title: "토큰 2종", desc: "액세스 토큰(30분)은 응답 본문으로 받아 메모리에만 두고, 리프레시 토큰(7일)은 HttpOnly + SameSite=Strict(+ 운영에서 Secure) 쿠키로 — 스크립트로 훔칠 수 없음." },
      { title: "자동 재발급", desc: "프론트는 401 을 받으면 /auth/refresh 를 딱 한 번만 호출(동시 요청은 재발급을 공유)해 새 토큰으로 재시도. '자동 로그인'을 켜면 새로고침 후에도 세션 복원." },
      { title: "비밀번호 변경 = 전체 로그아웃", desc: "JWT 는 서버가 폐기할 수 없으므로 passwordChangedAt 을 기준으로 그 이전에 발급된 토큰을 모두 거부. 본인 브라우저의 쿠키도 즉시 만료시켜 모든 기기에서 재로그인." },
      { title: "역할 클레임", desc: "토큰에 담긴 역할로 헤더 표시(회원님 / 직원님 / 관리자님)와 메뉴 노출을 결정하고, 서버는 매 요청 DB 상태로 재확인." },
      { title: "로그아웃", desc: "리프레시 쿠키를 만료시키고 클라이언트 상태를 정리. 쿠키 삭제 요청이 실패해도 탭에서는 로그아웃된 것처럼 동작." },
    ],
  },
  "Spring Cache": {
    context: "cms · domain/user/service/UserSecurityStateService",
    summary:
      "인증 필터가 매 요청마다 DB 를 읽지 않도록, 자주 쓰이지만 잘 안 바뀌는 사용자 보안 상태를 인메모리 캐시에 둡니다.",
    features: [
      { title: "userSecurityState 캐시", desc: "잠금 여부와 비밀번호 변경 시각만 담은 작은 객체를 Caffeine 에 캐시(최대 10,000개, 30초 만료)." },
      { title: "즉시 무효화", desc: "비밀번호 변경·관리자 잠금해제처럼 상태가 바뀌는 지점에서 @CacheEvict 로 바로 제거. 30초 만료는 evict 를 빠뜨렸을 때의 안전망." },
      { title: "체감 효과", desc: "DB(Aiven)가 원격이라 왕복 130ms 인 환경에서 요청당 쿼리 하나를 줄인 것이 응답 속도에 직접 반영." },
    ],
  },
  Flyway: {
    context: "cms · resources/db/migration/V1~V3",
    summary:
      "스키마 변경을 코드와 함께 버전 관리해, PC 두 대와 운영 서버가 같은 DB 를 써도 구조가 어긋나지 않게 합니다.",
    features: [
      { title: "마이그레이션 이력", desc: "V1 baseline(전체 스키마) → V2 구독 플랜(subscribed on/off 를 FREE/LITE/PRO/SUPER 로 확장, 기존 구독자 이관) → V3 결제 주기(월간/연간)." },
      { title: "데이터 이관 포함", desc: "컬럼 추가만이 아니라 기존 행 값 변환(UPDATE)까지 마이그레이션에 넣어 어느 환경에서 기동해도 결과가 같음." },
      { title: "기존 DB 수용", desc: "Flyway 도입 전부터 쓰던 개발 DB 는 baseline-on-migrate 로 'V1 상태'로 기록만 하고 V2 부터 적용." },
      { title: "테스트 DB 자동 구성", desc: "CI 와 로컬 테스트는 빈 MySQL 에 V1 부터 자동 적용해 매번 같은 스키마에서 95개 테스트 실행." },
    ],
  },
  Gradle: {
    context: "cms · build.gradle, Dockerfile, .github/workflows/ci.yml",
    summary:
      "빌드·테스트·패키징을 한 도구로 묶고, 그 결과가 Docker 이미지와 CI 로 그대로 이어지게 했습니다.",
    features: [
      { title: "Java 21 툴체인", desc: "로컬 · CI · Docker 빌드가 같은 JDK 21 을 쓰도록 toolchain 으로 고정." },
      { title: "테스트 격리", desc: "test 프로필은 별도 DB(company_cms_test)만 쓰고, 로컬은 local+test, CI 는 환경변수로 DB 를 받아 실행." },
      { title: "실행 가능 jar → Docker", desc: "bootJar 산출물을 Spring Boot 레이어(의존성 / 로더 / 애플리케이션)로 나눠 이미지 레이어 캐시를 살리고, alpine JRE 로 597MB → 406MB." },
      { title: "CI 캐시", desc: "GitHub Actions 에서 Gradle 캐시와 Docker 레이어 캐시를 재사용해 백엔드 이미지 빌드 3분 → 1분." },
    ],
  },
};
