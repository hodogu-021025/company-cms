# company-cms — STAR

[![CI](https://github.com/hodogu-021025/company-cms/actions/workflows/ci.yml/badge.svg)](https://github.com/hodogu-021025/company-cms/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

가상의 AI 데이터 분석 구독 서비스 **STAR** 의 **대외 홈페이지 + 사내 인트라넷**을 하나의 코드베이스로 구현한 풀스택 웹 애플리케이션입니다.
회원 가입·구독 결제·문의·채용 지원 같은 고객 기능과, 출퇴근·휴가·전자결재·사내 채팅·채용 관리 같은 직원 기능이 한 계정 체계(회원 < 직원 < 팀장 < 관리자) 위에서 동작합니다.

- **데모**: https://star.hdg3383.com (Oracle Cloud Always Free VM 에서 운영 중)
- **포트폴리오**: https://hdg3383.com — 이 프로젝트와 다른 프로젝트를 모아 둔 사이트 ([저장소](https://github.com/hodogu-021025/portfolio))
- **OOTD**: https://ootd.hdg3383.com — 같은 서버에서 함께 운영하는 팀 프로젝트 쇼핑몰 ([저장소](https://github.com/hodogu-021025/ootd))
- **백엔드** Spring Boot 4.1 · Java 21 · MySQL 8.4 · Flyway · JWT
- **프런트엔드** React 19 · TypeScript · Vite · React Router · Vitest
- **인프라** Docker Compose · Caddy(HTTPS) → nginx → Spring · GitHub Actions → GHCR

![STAR 홈](frontend/public/og-image.png)

> 이 사이트는 포트폴리오용 데모입니다. 결제는 모의 결제이며 실제 카드번호는 입력해도 거부됩니다.

---

## 목차

1. [주요 기능](#주요-기능)
2. [기술 스택](#기술-스택)
3. [아키텍처](#아키텍처)
4. [저장소 구조](#저장소-구조)
5. [로컬에서 실행하기](#로컬에서-실행하기)
6. [테스트](#테스트)
7. [배포](#배포)
8. [운영하며 다룬 보안·안정성 항목](#운영하며-다룬-보안안정성-항목)
9. [설계 문서](#설계-문서)
10. [AI 보조 개발에 대하여](#ai-보조-개발에-대하여)
11. [기여 · 라이선스](#기여--라이선스)

## 주요 기능

### 대외 홈페이지 (누구나)
- 서비스 소개·상세 기능·요금제·오시는 길(카카오맵/구글맵) · 공지사항
- **회원 가입** — 이메일 인증 코드, 아이디 찾기, 비밀번호 재설정, 자동 로그인(리프레시 토큰 회전)
- **구독 결제(모의)** — 월간/연간, 플랜 변경 시 일할 환불, 영수증, 결제 내역, 매일 05:00 자동 갱신
- **문의하기** — 첨부파일, 비공개 문의, 내 문의 조회, 답변 메일
- **채용** — 공고 열람, 지원서·이력서 제출, 시간제한이 있는 **온라인 적성검사**, 지원 현황, 결과 메일
- **STAR ChatBot** — 사이트 기능·요금제·가입 방법을 안내하는 규칙 기반 챗봇 (관리자가 미응답 질문을 보고 답을 학습시킴)

### 사내 인트라넷 (직원 이상)
- **출퇴근** — 출근/퇴근, 초과근무, 정정 요청·승인, 팀 현황, 자동 퇴근 처리 배치
- **휴가** — 신청·승인·잔여일, 공휴일 자동 동기화(공공데이터포털)
- **전자결재** — 기안서·지출결의서 작성, 결재선, 첨부
- **사내 채팅** — 1:1·그룹·회사 채팅방, 답장·수정·삭제, 공지 고정, 첨부, 읽음, SSE 실시간 알림
- **일정·공지·게시판**, 부서 조직도, 오늘의 알림 카드(좁은 화면에서는 헤더 알림 벨)

### 관리자 (팀장·관리자)
- 계정·권한 등급 관리, 부서, 공휴일, 문의 처리, 결제·환불 관리(환불 견적), 통계(방문·페이지), 챗봇 미응답 질문
- 채용 공고·적성검사 문항·지원서 심사(합격/불합격 메일 발송 상태 추적)
- 모든 관리 행위는 **감사 로그**로 남음

## 기술 스택

| 영역 | 기술 |
|---|---|
| **언어 · 런타임** | Java 21 (Eclipse Temurin), TypeScript 6, Node.js 24 |
| **백엔드** | Spring Boot 4.1 (Web MVC · Data JPA · Security · Validation · Mail · Cache · Scheduling), JJWT 0.12, Caffeine, Lombok, AWS SDK for Java v2 (S3) |
| **데이터베이스** | MySQL 8.4, Flyway (V1~V60, 테이블 40개), HikariCP |
| **프런트엔드** | React 19, React Router 7, Vite 8, oxlint |
| **테스트** | JUnit 5 · Spring Boot Test (360여 개, 실제 MySQL), Vitest 5 · Testing Library · jsdom (580여 개) |
| **실시간** | Server-Sent Events (사내 채팅·알림) |
| **인프라** | Docker · Docker Compose (멀티스테이지, amd64/arm64), nginx 1.27, Caddy 2 (Let's Encrypt), Oracle Cloud (Always Free VM 2대, Object Storage) |
| **CI/CD** | GitHub Actions (테스트 → 이미지 빌드 → GHCR 푸시, 가동 감시), GitHub Container Registry, 배포 스크립트(`deploy-oracle.sh`) |
| **외부 서비스** | Resend (SMTP 메일), 카카오맵 / Google Maps, 공공데이터포털 특일 정보 API (공휴일) |
| **개발 도구** | IntelliJ IDEA, MySQL Workbench (ERD), Git · GitHub CLI, Claude Code |

### 사내 인트라넷

위 공통 스택 위에서 인트라넷 기능별로 쓴 기술과 구현 방식입니다.

| 기능 | 기술 · 구현 |
|---|---|
| **권한** | Spring Security 4단계 역할(회원 < 직원 < 팀장 < 관리자). `/api/intranet/**` 는 직원 이상만 접근하고 서비스 계층에서 한 번 더 검사. 프런트는 `RequireEmployee` · `RequireManager` · `RequireAdmin` 라우트 가드 |
| **실시간 알림** | **SSE** (Spring `SseEmitter`). 서버는 "무엇이 바뀌었는지" 신호만 보내고 화면은 기존 조회 API 로 다시 읽음. `EventSource` 는 인증 헤더를 붙일 수 없어 **1회용 스트림 티켓**으로 연결. 주기적 유지 신호, 사유를 담은 종료(`timeout` · `revoked` · `limit`), 사용자당 연결 수 상한 |
| **이벤트 처리** | `@TransactionalEventListener(AFTER_COMMIT)` — DB 커밋이 끝난 뒤에만 알림·실시간 신호를 보내 롤백된 내용이 알림으로 나가지 않음 |
| **폴링 보조** | 직접 만든 `usePoll` 훅 — 응답이 끝난 뒤 다음 요청, 숨은 탭에서는 쉼, 순번(seq)으로 늦게 도착한 옛 응답 무시 |
| **사내 채팅** | 1:1 · 그룹 · 회사 채팅방, 읽음 표시, 답장 · 수정 · 삭제 · 공지 고정, 첨부는 Object Storage(S3 호환), 마지막 활동 시각으로 접속 상태 표시, 모듈 캐시로 패널을 다시 열 때 즉시 그리기, HTML Audio 알림음(브라우저 자동 재생 차단 처리) |
| **근태** | 출퇴근 · 초과근무 · 정정 요청. 정정 승인은 **비관적 잠금**(`PESSIMISTIC_WRITE`). `@Scheduled` 배치로 18:00 자동 퇴근 · 자정 마감, 서버가 꺼져 있던 동안 놓친 처리는 기동 때 따라잡음 |
| **휴가 · 공휴일** | 휴가 신청 · 승인. 공휴일은 **공공데이터포털 특일 정보 API** 로 매월 자동 동기화, 관리자가 직접 추가 가능 |
| **전자결재** | 기안서 · 지출결의서, 결재선(단계) · 참조(CC) · 결재 이력 · 첨부. 같은 문서를 동시에 결재하지 못하도록 **비관적 잠금** |
| **알림 · 일정 · 조직** | 알림 카드(좁은 화면에서는 헤더 알림 벨), 일정, 내 부서 · 조직도. 오래된 알림은 보존 기간이 지나면 배치로 정리 |
| **감사 로그** | 권한 변경 · 계정 잠금/삭제 · 부서 배정 · 공휴일 · 결제 환불 · 챗봇 답변 같은 관리 행위를 누가 · 언제 · 무엇을 했는지 기록하고 관리자 화면에서 조회 |
| **테스트** | 백엔드 통합 테스트는 실제 MySQL 에서, 프런트는 jsdom 에 없는 `EventSource` 를 가짜 구현으로 바꿔 SSE 연결 · 재연결까지 검증 |

설계 과정은 [docs/sse-migration.md](docs/sse-migration.md) 에 단계별로 기록되어 있습니다.

## 아키텍처

```
                 ┌──────────────── Oracle Cloud (web VM) ─────────────────┐
 브라우저 ──HTTPS──▶ Caddy (TLS, 보안 헤더) ──▶ nginx (정적 파일, /api 프록시) ──▶ Spring Boot
                 └────────────────────────────────────┬───────────────────┘
                                                      │ 같은 서브넷 (DB VM 은 공인 IP 없음)
                                              MySQL 8.4 (DB VM)   Object Storage (첨부파일, S3 호환)
```

- 브라우저는 nginx 하나만 바라보고(`/api/*` 는 같은 오리진에서 프록시) CORS·쿠키 문제를 피합니다.
- 인증은 **액세스 토큰(JWT, 메모리) + 리프레시 토큰(HttpOnly 쿠키, 회전·패밀리 추적)** 입니다.
- 스키마는 **Flyway** 마이그레이션(`cms/src/main/resources/db/migration`)으로만 바뀝니다.
- 실시간 알림(채팅·알림 카드)은 **SSE** 로 전달합니다 ([설계 문서](docs/sse-migration.md)).
- 배치: 자동 퇴근(18:00/24:00), 구독 갱신(05:00), 공휴일 동기화(매월 1일), 이력서·로그·알림 보존 기간 정리, 파일 삭제 재시도 등 (`BatchJobs.java`).

## 저장소 구조

```
cms/        Spring Boot 백엔드 (domain/* 에 기능별 패키지, common/* 에 보안·저장소·예외 등 공통)
frontend/   React 프런트엔드 (pages, components, api, data, auth)
deploy/     운영 배포: Caddyfile, nginx.conf, docker-compose.prod.yml, DB VM 안내, 배포 스크립트
docs/       설계 문서
mysql/      ERD(MySQL Workbench)와 초기 스키마 스케치
docker-compose.yml   로컬에서 전체 스택을 컨테이너로 띄우는 구성
```

## 로컬에서 실행하기

### 준비물
- Java 21, Node.js 24, MySQL 8.x (또는 Docker)

### 1) 데이터베이스
```sql
CREATE DATABASE company_cms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```
테이블은 백엔드가 처음 뜰 때 Flyway 가 만듭니다.

### 2) 백엔드
```bash
cp cms/src/main/resources/application-local.yml.example cms/src/main/resources/application-local.yml
# 파일 안의 주석대로 DB 접속 정보, JWT 시크릿, (선택) 메일·공휴일 API 키를 채운다. 이 파일은 커밋되지 않는다.
cd cms && ./gradlew bootRun          # http://localhost:8080
```
- 메일 비밀번호를 비워 두면 인증 코드가 메일 대신 서버 로그에 찍힙니다(로컬 프로필은 실제 발송을 하지 않습니다).
- 첫 기동 때 `admin` 계정이 없으면 설정의 부트스트랩 비밀번호로 만들어집니다.

### 3) 프런트엔드
```bash
cd frontend && npm ci && npm run dev   # http://localhost:5173 (API 는 8080 으로 프록시)
```
카카오맵을 보려면 `frontend/.env.example` 을 `.env.local` 로 복사해 키를 넣습니다. 없으면 구글맵 임베드로 대체됩니다.
푸터·오시는 길의 운영자 정보도 같은 파일의 `VITE_COMPANY_*` 로 넣습니다(비우면 데모 값).

### 전체 스택을 컨테이너로
```bash
cp .env.example .env     # 값 채우기
docker compose up --build -d   # http://localhost
```

## 테스트

```bash
# 백엔드 (MySQL 이 필요합니다. CI 는 서비스 컨테이너를 씁니다 — .github/workflows/ci.yml 참고)
cd cms && JAVA_TOOL_OPTIONS="-Duser.timezone=UTC" ./gradlew test

# 프런트엔드
cd frontend && npm test            # vitest
cd frontend && npm run lint        # oxlint
```

- 백엔드 365개 테스트(통합 테스트는 실제 MySQL 에 Flyway 적용 후 실행), 프런트엔드 581개 테스트.
- 요금표(`frontend/src/data/planPrices.json`)는 프런트·백엔드 양쪽 테스트가 같은 값을 쓰는지 계약 테스트로 확인합니다.
- `master` 푸시마다 CI 가 테스트 → Docker 이미지(amd64/arm64) 빌드 → GHCR 푸시를 수행합니다.

## 배포

- `deploy/scripts/deploy-oracle.sh` — Oracle Cloud VM 에 처음 배포할 때 단계별로 안내하는 위저드. 재배포는 `--redeploy`.
- `deploy/db/README.md` — 사설망 DB VM(MySQL 8.4) 구성과 백업.
- 서버는 CI 가 올린 이미지를 `pull` 만 하며(`deploy/docker-compose.prod.yml`), `IMAGE_TAG=sha-xxxxxxx` 로 특정 커밋에 고정할 수 있습니다.
- 비밀값은 서버의 `.env` 에만 있고 저장소에는 `.env.example` 템플릿만 둡니다. 서버 주소 같은 환경 정보는 위저드가 남기는 `deploy/.oracle-wizard.env`(커밋되지 않음)에서 읽습니다.

## 운영하며 다룬 보안·안정성 항목

실제로 운영하면서 점검하고 고친 것들입니다. 각 항목은 테스트와 함께 커밋되어 있습니다.

- 프록시 계층에서 `Forwarded`/`X-Forwarded-*` 신뢰 범위 제한, `server_tokens off`, 업로드 경로에만 25MB 허용(그 외 1MB)
- 로그인 스로틀: IP 기준 + 계정 기준(시간당 50회, 알려진 IP 예외), 비밀번호 재확인(이메일 변경·탈퇴)도 5회 실패 시 15분 차단
- 이메일 인증 코드: 행 잠금으로 동시 검증 방지, IP 당 시도 제한, 메일 제목에 코드 노출 금지
- 리프레시 토큰: 회전 + 재사용 감지, 토큰 패밀리 최대 수명 30일, 토큰 타입 분리
- 결제: 가격은 서버에서만 계산, 실제 카드번호 거부·브랜드/끝 4자리만 저장, 환불 견적 API, 감사 로그
- 동시성: 채용 지원서 `@Version` 낙관적 잠금(충돌 시 409), 중복 지원 방지, 결과 메일 전송 상태 추적
- 개인정보: 탈퇴 시 지원서 익명화, 이력서·접근 로그·알림 보존 기간 만료 배치, 파일 삭제 실패 재시도
- 운영 프로필에서 메일 설정 누락 시 기동 실패(fail-fast), 로컬 프로필은 메일 발송 차단
- 출퇴근 기록이 영원히 "근무 중"으로 남지 않도록 자정 자동 마감 + 알림

## 설계 문서

- [docs/sse-migration.md](docs/sse-migration.md) — 폴링에서 SSE 로 옮긴 실시간 알림 설계와 단계별 구현 기록

## AI 보조 개발에 대하여

이 프로젝트는 **Claude Code(Anthropic)** 를 페어 프로그래밍 도구로 사용해 개발했습니다. 요구사항 정의·설계 결정·검수·운영은 개발자가 하고, 구현과 테스트 작성의 상당 부분에 AI 를 활용했으며, 해당 커밋에는 `Co-Authored-By` 로 표시해 두었습니다.

## 기여 · 라이선스

- 기여 방법은 [CONTRIBUTING.md](CONTRIBUTING.md), 행동 강령은 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), 보안 취약점 제보는 [SECURITY.md](SECURITY.md) 를 봐 주세요.
- 서드파티 자산·라이브러리 출처는 [CREDITS.md](CREDITS.md) 에 있습니다.
- 이 저장소는 [MIT 라이선스](LICENSE) 로 배포됩니다.
