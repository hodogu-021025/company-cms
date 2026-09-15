# SSE 전환 설계 (0단계 확정본)

- 작성일: 2026-09-15
- 상태: 설계 확정, 구현 전
- 대상: 인트라넷 채팅 알림, 알림 카드

---

## 1. 목표

- 인트라넷의 주기 조회(폴링)를 서버 푸시(SSE) 신호로 바꿔 새 메시지와 알림을 1초 안에 보여준다.
- 대화가 없을 때 반복되는 요청을 줄인다.
- 기존 조회 API, 권한 검사, 304 캐시는 그대로 쓴다. 서버는 "무엇이 바뀌었는지" 신호만 보낸다.

---

## 2. 현재 구조 (조사 결과)

### 2.1 주기 조회 4곳

| 화면 | 파일 | 간격 | 호출 | 도는 조건 |
|---|---|---|---|---|
| 채팅 버튼 배지 | `frontend/src/components/intranet/IntranetChatButton.tsx` | 4초 | `GET /api/intranet/chat/unread` | 인트라넷, 패널 닫힘 |
| 채팅 방 목록 | `frontend/src/components/intranet/IntranetChatPanel.tsx` | 5초 | `GET /api/intranet/chat/rooms` | 패널 열림 |
| 열린 방 메시지 | `frontend/src/components/intranet/IntranetChatPanel.tsx` | 3초 | `GET /api/intranet/chat/rooms/{id}/messages` (ETag 304) | 방 열림 |
| 알림 카드 | `frontend/src/components/intranet/NotificationCard.tsx` | 30초, 화면 이동 시 | `fetchLeaveApprovals`, `fetchNotifications`, `fetchMyPendingLeaves` | 인트라넷 |

폴링 훅은 `frontend/src/lib/usePoll.ts` 하나이고, 알림 카드만 `setInterval`을 따로 쓴다.

### 2.2 전환 때 반드시 챙길 의존 관계

- **온라인 표시**: 채팅 목록과 배지 조회가 `MessengerService.touchLastSeen`을 부른다. 30초 쓰기 제한, 온라인 판정 창 2분. 폴링을 늦추면 온라인 표시가 멈춘다.
- **인증**: `JwtAuthenticationFilter`는 `Authorization` 헤더만 읽고, 매 요청 잠금 상태와 비밀번호 변경 시각을 확인한다. 브라우저 `EventSource`는 헤더를 붙일 수 없다.
- **트랜잭션**: `MessengerService`는 클래스 전체가 `@Transactional`이다. 휴가 결정의 봇 메시지와 알림 카드 기록도 결정 트랜잭션 안에서 이벤트로 처리된다.
- **휴가 이벤트**: `LeaveService.approve`, `reject`만 `LeaveDecidedEvent`를 낸다. `request`, `cancel`은 이벤트가 없다.
- **참여자 조회**: `ChatRoomMemberRepository`에 방 참여자 id를 한 번에 읽는 쿼리가 없다.
- **읽음 동기화**: 봇 방을 읽으면 `BotRoomReadEvent`로 알림 카드의 휴가 알림이 읽음 처리되고, 알림 카드에서 다 읽으면 `LeaveNotificationsReadEvent`로 봇 방이 읽음 처리된다.
- **운영 구성**: 백엔드 컨테이너 한 대. 요청은 Caddy(HTTPS), nginx(`/api/`), Spring 순으로 지난다.
- **쿼리 수 테스트**: `MessengerQueryCountTest`가 목록 8, 배지 4, 사용자 4, 메시지 6, 보내기 8 이하와 "폴링에는 알림 쿼리가 없어야 한다"를 지킨다.

---

## 3. 확정 결정

| # | 결정 | 이유 |
|---|---|---|
| D1 | 신호만 보내고 내용은 기존 API로 재조회 | 메시지 응답에 보는 사람별 값(`mine`)이 있어 직접 전송하면 사람마다 따로 만들어야 한다. 권한 검사와 304를 그대로 쓴다 |
| D2 | 스트림 하나에 신호 두 종류: `chat`, `notifications` | 발행 지점마다 판단할 것을 줄인다. 재조회는 저렴하다(배지 집계 1, 목록 1, 메시지 304) |
| D3 | 경로 `GET /api/intranet/stream`, 티켓 `POST /api/intranet/stream/ticket` | 알림도 같은 스트림이라 채팅 전용 이름을 쓰지 않는다. 기존 `/api/intranet/**` 직원 권한 규칙이 그대로 적용된다 |
| D4 | 30초짜리 1회용 티켓으로 인증 | 헤더를 쓸 수 없고, 토큰을 주소에 넣지 않기 위해 |
| D5 | 신호는 트랜잭션 커밋 뒤에만 전송 | 커밋 전에 보내면 받는 쪽이 아직 없는 데이터를 조회한다 |
| D6 | 스트림 제한 시간 30분, 25초마다 유지 신호 | 죽은 연결을 정리하고, 권한 변경이 늦어도 30분 안에 반영된다 |
| D7 | 유지 신호마다 접속 시각 갱신 | 폴링을 늦춰도 온라인 표시가 유지된다 |
| D8 | 연결됐을 때 대비 폴링: 채팅 60초, 알림 카드 5분. 끊기면 지금 간격으로 복귀 | 신호 유실에 대비하고, 끊겨도 지금보다 나빠지지 않는다 |
| D9 | 공지 게시·수정·삭제 신호 포함 | 공지 방은 직원 전체 대상이라 효과가 가장 크다 |
| D10 | 탭 하나에 연결 하나, 여러 화면이 공유 | 화면마다 연결하면 탭당 연결이 3개가 된다 |
| D11 | 계정 잠금·삭제·권한 회수 시 그 사람 연결을 즉시 종료 | 30분을 기다리지 않고 차단한다 |
| D12 | 1·2단계 뒤 3단계에서 1차 배포, 5단계에서 2차 배포 | 프론트를 붙이기 전에 서버 스트림만 운영에서 먼저 검증한다 |

---

## 4. 신호 형식

```
: connected

event: chat
data: {"roomId":12}

event: chat
data: {"roomId":null}

event: notifications
data: {}

: ping
```

- `: connected`, `: ping`은 SSE 주석이라 브라우저가 무시한다. `connected`는 프록시가 응답 헤더를 바로 넘기게 하고, `ping`은 서버가 전송 실패로 죽은 연결을 찾게 한다.
- `chat`에 `roomId`가 있으면 그 방에 변화가 있다. 받는 쪽은 배지와 목록을 다시 읽고, 그 방이 열려 있으면 메시지도 다시 읽는다.
- `chat`의 `roomId`가 `null`이면 목록 수준 변화(고정 등)다. 배지와 목록만 다시 읽는다.
- `notifications`는 알림 카드 전체(결정할 휴가, 알림, 내 진행 중 휴가)를 다시 읽는다.
- 연결이 열리면(`open`) 클라이언트가 전체를 한 번 다시 읽어 끊긴 동안 놓친 변화를 메운다.

---

## 5. 발행 지점

### 5.1 `chat`

| 변화 | 위치 | 받는 사람 | roomId |
|---|---|---|---|
| 메시지 보내기 | `MessengerService.send` | 방 참여자 전원 | 그 방 |
| 첨부 보내기 | `MessengerService.sendAttachment` | 방 참여자 전원 | 그 방 |
| 메시지 수정 | `MessengerService.editMessage` | 방 참여자 전원 | 그 방 |
| 메시지 삭제 | `MessengerService.deleteMessage` | 방 참여자 전원 | 그 방 |
| STAR Bot 알림 | `MessengerService.sendBotMessage` | 받는 사람 | 봇 방 |
| 새 1:1 방 | `MessengerService.openDirectRoom` | 두 사람 | 그 방 |
| 상단 고정 | `MessengerService.setPinned` | 본인 | null |
| 읽음 위치 전진 | `MessengerService.listMessages` | 본인 | 그 방 |
| 공지 게시·수정·삭제 | `announceNotice`, `updateNotice`, `retractNotice` | 연결된 직원 전원 | 공지 방 |
| 알림 카드에서 휴가 알림을 다 읽음 | `MessengerService.onLeaveNotificationsRead` | 본인 | 봇 방 |

> 읽음 위치 신호는 **실제로 전진했을 때만** 보낸다. 무조건 보내면 "신호, 재조회, 읽음 갱신, 신호"가 되풀이된다.

### 5.2 `notifications`

| 변화 | 위치 | 받는 사람 |
|---|---|---|
| 휴가 신청 | `LeaveService.request` (새 이벤트) | 본인, 같은 부서 팀장, 관리자 전원 |
| 휴가 취소 | `LeaveService.cancel` (새 이벤트) | 본인, 같은 부서 팀장, 관리자 전원 |
| 1차 승인, 최종 승인, 반려 | `LeaveDecidedEvent` | 본인, 같은 부서 팀장, 관리자 전원 |
| 알림 읽음 | `NotificationService.markRead`, `markAllRead`, `markLeaveRead` | 본인 |

결정권자는 기존 `UserRoleRepository.findUsersByRoleAndDepartment`, `findUsersByRole`로 구한다. 단계와 무관하게 셋 모두에게 보낸다. 재조회라 넉넉히 보내도 해가 없다.

### 5.3 새로 만들 것

- `ChatRoomMemberRepository.findUserIdsByRoomId(roomId)`: 방 참여자 id 목록, 쿼리 1
- `LeaveChangedEvent(requesterId, department)`: 신청·취소 때 발행
- `IntranetStreamEvent(type, recipientIds, allStaff, roomId)`: 트랜잭션 안에서 받는 사람까지 계산해 발행
- `IntranetStreamPublisher`: `@TransactionalEventListener(phase = AFTER_COMMIT, fallbackExecution = true)`로 받아 전송

---

## 6. 인증

1. 브라우저가 `POST /api/intranet/stream/ticket`을 부른다. 기존 JWT 필터가 잠금과 비밀번호 변경까지 검사한다. 응답은 `{"ticket":"...","expiresInSeconds":30}`.
2. `GET /api/intranet/stream?ticket=...`으로 연결한다.
3. `StreamTicketFilter`가 `JwtAuthenticationFilter` 앞에서 이 경로의 GET만 처리한다. 티켓을 원자적으로 꺼내 삭제하고, 발급 때 저장한 userId, username, 역할로 인증을 세운다. 연결 순간 잠금 상태를 한 번 더 확인한다.
4. 이후에는 기존 `/api/intranet/**` 직원 권한 규칙이 그대로 적용된다.
5. 티켓 저장소는 서버 메모리(`ConcurrentHashMap`)이고, 발급할 때 만료된 것을 정리한다. 서버가 한 대라 충분하다.
6. 티켓이 주소에 실리므로 nginx 스트림 경로는 접근 로그를 끈다.

---

## 7. 연결 수명

- `new SseEmitter(30분)`로 만들고, 연결 즉시 `: connected`를 보낸다.
- 사용자당 연결은 최대 5개. 넘으면 가장 오래된 연결을 닫는다.
- 25초마다 모든 연결에 `: ping`을 보내고 실패한 연결을 제거한다. 스케줄링 설정을 새로 추가한다(현재 `@EnableScheduling` 없음).
- 같은 주기에 연결된 사용자의 접속 시각을 갱신한다. `touchLastSeen`의 30초 쓰기 제한을 재사용하도록 공개 메서드를 하나 둔다.
- 한 연결에 유지 신호와 이벤트가 동시에 쓰일 수 있어 연결마다 잠금으로 순서를 지킨다. `SseEmitter.send`는 동시 호출에 안전하지 않다.
- `UserService.lockUser`, `deleteUser`, `revokeRole` 때 그 사람의 연결을 모두 닫는다.
- 전송은 우선 요청 스레드에서 바로 한다. 공지 방송 대상이 크게 늘면 별도 실행기로 옮긴다.

---

## 8. 프론트 구조

- `frontend/src/lib/intranetStream.ts`: 탭당 하나인 연결 관리자. `subscribe(type, cb)`, 연결 상태 구독, `start()`, `stop()`.
- 연결 조건은 지금 폴링과 같다. 직원·관리자 로그인 상태에서 인트라넷 화면일 때만 연결하고, 로그아웃하거나 벗어나면 닫는다.
- 재연결: 오류가 나면 연결을 닫고 1, 2, 4, 8, 16, 30초 간격(±20% 무작위)으로 새 티켓을 받아 다시 연결한다. 티켓이 1회용이라 브라우저 자동 재시도는 쓰지 않는다. 연결되면 간격을 초기화하고 모든 구독자에게 전체 재조회를 알린다.
- 구독자별로 300ms 안에 온 신호는 묶어 재조회를 한 번만 한다.
- 소비 화면
  - `IntranetChatButton`: `chat`이 오면 배지 재조회. 알림음 규칙은 그대로.
  - `IntranetChatPanel`: `chat`이 오면 목록 재조회, `roomId`가 열린 방이면 메시지 재조회.
  - `NotificationCard`: `notifications`가 오면 전체 재조회.
- 폴링 간격은 연결되어 있으면 D8의 대비 간격, 끊겨 있으면 지금 간격.
- 탭이 숨겨져도 연결은 유지하고, 재조회는 다시 보일 때 한 번 한다(`usePoll` 기존 동작).

---

## 9. 인프라

- **nginx** (`deploy/nginx.conf`): `location = /api/intranet/stream`을 `/api/` 블록과 같은 resolver, `$backend` 변수, 전달 헤더로 추가하고 다음을 넣는다.
  ```nginx
  proxy_buffering off;
  proxy_cache off;
  proxy_read_timeout 1h;
  gzip off;
  access_log off;
  ```
- **Spring 응답 헤더**: `Cache-Control: no-cache`, `X-Accel-Buffering: no`.
- **Caddy**: `text/event-stream` 응답은 기본으로 즉시 흘려보낸다. 3단계에서 운영 확인한다.
- **로컬 개발**: Vite 프록시(`/api`)가 스트림을 그대로 넘긴다. 로컬은 HTTP/1.1이라 브라우저의 호스트당 동시 연결 6개 제한이 있으니 탭은 서너 개까지만 열어 검증한다. 운영은 Caddy가 HTTP/2라 해당 없음.

---

## 10. 테스트 영향

### 백엔드

- 새로 작성
  - 티켓 발급, 만료, 재사용 거절, 티켓 없이 401, 직원 아닌 계정 403
  - 커밋 뒤에만 전송, 롤백되면 미전송
  - 받는 사람 계산: 다른 방 참여자에게는 안 감, 공지는 연결된 직원 전원
  - 계정 잠금 시 연결 종료, 유지 신호 실패 시 정리, 사용자당 5개 제한
- 수정
  - `MessengerQueryCountTest`: 보내기 상한에 참여자 조회 1 반영. "폴링에는 알림 쿼리가 없어야 한다"는 그대로 통과해야 한다.

### 프론트

- 새로 작성: 가짜 `EventSource`로 연결, 신호 수신, 재연결 간격, 전체 재조회, 로그아웃 종료, 300ms 묶기
- 수정: `IntranetChatButton.test.tsx`, `IntranetChatPanel.test.tsx`, `NotificationCard.test.tsx`에 스트림 모듈 모의를 넣는다. 기본은 끊김 상태로 두어 기존 폴링 테스트를 유지하고, 연결 상태 테스트를 추가한다.

---

## 11. 범위 밖

- 백엔드 여러 대 운영. 티켓과 연결이 서버 메모리에 있어 Redis 같은 중계가 필요하다.
- 메시지 내용 직접 전송, 입력 중 표시, 실시간 읽음 표시
- 모바일 푸시, 브라우저 알림 권한

---

## 12. 위험과 대응

| 위험 | 대응 | 확인 단계 |
|---|---|---|
| nginx 버퍼링으로 운영에서만 지연 | 스트림 전용 location, 응답 헤더 | 3 |
| 재배포 때 전원 끊김 | 재연결과 전체 재조회, 끊긴 동안 기존 간격 폴링 | 3, 5 |
| 읽음 신호 되풀이 | 실제 전진 시에만 발행, 클라이언트 300ms 묶기 | 2, 5 |
| 죽은 연결 누적 | 유지 신호 실패 시 제거, 사용자당 5개 제한 | 1 |
| 온라인 표시 멈춤 | 유지 신호마다 접속 시각 갱신 | 2 |
| 동시 전송 오류 | 연결별 잠금 | 1 |
| 티켓 노출 | 30초 1회용, 스트림 경로 접근 로그 끔 | 1, 3 |

---

## 13. 단계별 작업

알림 카드와 휴가 신청·취소 신호가 범위에 들어와 처음 계획보다 2~3시간 늘었다.

| 단계 | 내용 | 시간 | 완료 기준 |
|---|---|---|---|
| 1 | 백엔드 연결 기반: 레지스트리, 티켓, 필터, 스트림 API, 유지 신호, 잠금 시 종료, 테스트 | 7~9h | 로컬 `curl -N`에 25초마다 ping |
| 2 | 발행: 스트림 이벤트와 전송기, 채팅 10곳, 알림 4곳, 휴가 신청·취소 이벤트, 참여자 쿼리, 접속 시각, 테스트 | 9~12h | 메시지를 보내면 상대 curl에 1초 안에 `event: chat` |
| 3 | nginx 설정, 1차 배포, 운영 curl 검증 | 2~3h | 운영에서 ping과 chat이 즉시 도착, 재배포 뒤 재접속 |
| 4 | 프론트 연결 관리자, 구독 훅, 재연결, 테스트 | 5~6h | 단위 테스트 통과, 화면 변화 없음 |
| 5 | 채팅 버튼·패널·알림 카드 연결, 폴링 간격 전환, 기존 테스트 수정, 2차 배포 | 7~9h | 아래 체크리스트 통과 |
| 6 | 관찰과 정리: 연결 수 로그, 대비 폴링 완화, 이 문서에 결과 기록 | 2~3h | 하루치 운영 로그 이상 없음 |

**합계 32~42시간.** 각 단계는 커밋 하나로 묶는다.

### 5단계 운영 체크리스트

- [ ] 다른 계정의 브라우저 두 개로 메시지를 보내면 1초 안에 상대 화면에 표시
- [ ] 관리자가 공지를 올리면 직원 배지가 즉시 증가
- [ ] 휴가 신청 시 팀장·관리자 알림 카드에 즉시 표시
- [ ] 승인 시 신청자의 STAR Bot 방과 알림 카드에 즉시 표시
- [ ] 재배포 중 끊긴 뒤 자동 재연결, 그 사이 보낸 메시지 표시
- [ ] 30분 넘게 켜 둔 탭이 계속 수신
- [ ] 온라인 표시 정상
- [ ] 계정을 잠그면 그 사람의 스트림이 즉시 종료

---

## 14. 되돌리기

- 1~3단계: 프론트가 쓰지 않으므로 그대로 두어도 무해하다. 필요하면 해당 커밋을 되돌린다.
- 5단계에서 문제가 생기면 5단계 커밋만 되돌린다. 폴링으로 돌아가고, 서버 스트림은 남아 있어도 무해하다.
