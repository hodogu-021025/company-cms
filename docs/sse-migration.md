# SSE 전환 설계 (0단계 확정본)

- 작성일: 2026-09-15 (점검 반영 2차)
- 상태: 1단계 구현(`b5b814e`), 2단계 구현(`24dd7b2`), 3단계 운영 배포(`7d6f3ba`), 4단계 프론트 연결 관리자 구현(`cabbdb1`), 5단계 화면 연결·운영 배포(`4438f60`). 구현하며 설계와 달라진 점은 해당 절에 "구현:"으로 적었다.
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
- **프론트 갱신 신호**: 알림 카드는 이미 창 이벤트 `notifications-changed`, `leave-approvals-changed`를 듣고 다시 읽는다. 채팅 패널도 봇 방을 읽으면 `announceNotificationsChanged()`를 부른다. SSE 신호는 이 창 이벤트에 얹는다(8절).
- **접근 로그**: 백엔드의 `AccessLogInterceptor`는 `/api/intranet/**` 전체를 제외하므로 스트림 주소의 티켓이 DB 접근 로그에 남지 않는다. nginx 접근 로그만 따로 끈다(9절).
- **테스트 방식**: 백엔드 테스트는 전부 MockMvc다. MockMvc는 비동기 응답의 첫 바이트를 기다리지 않으므로 스트림 수신 검사는 실제 포트 테스트가 필요하다(10절).
- **운영 구성**: 백엔드 컨테이너 한 대. 요청은 Caddy(HTTPS), nginx(`/api/`), Spring 순으로 지난다. 종료 훅과 스케줄링 설정은 아직 없다.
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
| D8 | 연결됐을 때 대비 폴링: 채팅 10분, 알림 카드 20분. 끊기면 지금 간격으로 복귀 | 조용히 죽은 연결은 `alive`가 끊기는 것으로 약 80초 안에 알아채므로, 폴링은 그 감지마저 실패한 경우의 마지막 안전망이다. 다시 붙을 때 전체를 한 번 읽으므로 간격이 길어도 끊김은 메워진다 |
| D9 | 공지 게시·수정·삭제 신호 포함 | 공지 방은 직원 전체 대상이라 효과가 가장 크다 |
| D10 | 탭 하나에 연결 하나, 여러 화면이 공유 | 화면마다 연결하면 탭당 연결이 3개가 된다 |
| D11 | 계정 잠금·삭제·권한 회수 시 그 사람 연결을 즉시 종료 | 30분을 기다리지 않고 차단한다 |
| D12 | 1·2단계 뒤 3단계에서 1차 배포, 5단계에서 2차 배포 | 프론트를 붙이기 전에 서버 스트림만 운영에서 먼저 검증한다 |
| D13 | SSE 신호를 기존 창 이벤트로 흘려보낸다 | 알림 카드는 코드 변경 없이 동작한다. 새 구독 API를 만들지 않는다 |
| D14 | 전원 대상 신호는 클라이언트가 0~1초 무작위로 늦춰 재조회 | 공지 한 건에 직원 전원이 같은 순간 원격 DB를 두드리지 않게 한다 |
| D15 | 숨긴 탭에서도 `chat` 신호를 받으면 배지를 다시 읽고 알림음을 낸다 | 다른 창에서 일할 때 새 메시지를 알리는 것이 알림의 목적이다 |
| D16 | 서버가 정상 종료한 연결은 즉시 재연결, 오류로 끊긴 연결만 점점 늦춰 재연결 | 30분 제한과 재배포는 오류가 아니다 |

---

## 4. 신호 형식

```
: connected

event: chat
data: {"roomId":12,"broadcast":false}

event: chat
data: {"roomId":null,"broadcast":false}

event: notifications
data: {"broadcast":true}

event: alive
data: {"everyMs":25000}
```

- `: connected`는 SSE 주석이라 브라우저가 무시한다. 연결 확인용이고 없어도 동작한다(헤더는 nginx 버퍼링만 끄면 바로 나간다).
- `alive`는 유지 신호다. 서버는 이것으로 전송 실패한 죽은 연결을 찾고, 클라이언트는 이것이 끊기는 것을 보고 조용히 죽은 연결을 알아챈다. `everyMs`는 다음 신호까지의 주기이고, 클라이언트는 그 세 배가 지나도록 아무것도 못 받으면 다시 연결한다. 주석이 아니라 이름 있는 이벤트인 이유가 여기에 있다.
- `chat`에 `roomId`가 있으면 그 방에 변화가 있다. 받는 쪽은 배지와 목록을 다시 읽고, 그 방이 열려 있으면 메시지도 다시 읽는다.
- `chat`의 `roomId`가 `null`이면 목록 수준 변화(고정 등)다. 배지와 목록만 다시 읽는다.
- `notifications`는 알림 카드 전체(결정할 휴가, 알림, 내 진행 중 휴가)를 다시 읽는다.
- `attendance`는 본인 근태 기록이 바뀌었다는 뜻이다(출근·퇴근·초과 근무 시작과 종료·18:00 자동 퇴근). 근태 화면이 오늘 근태와 월별 표를 다시 읽는다. 1분마다 올라가는 근무 시간은 신호 없이 화면이 계산한다. 근무 종료 시각을 지나 다시 읽는 동작은 연결이 끊겼을 때만 쓰는 대비책이다.
- `broadcast`가 `true`면 여러 사람에게 동시에 간 신호다. 클라이언트는 0~1초 무작위로 늦춰 재조회한다(D14).
- 연결이 열리면(`open`) 클라이언트가 전체를 한 번 다시 읽어 끊긴 동안 놓친 변화를 메운다. `Last-Event-ID`는 쓰지 않는다.

---

## 5. 발행 지점

### 5.1 `chat`

| 변화 | 위치 | 받는 사람 | roomId | 비고 |
|---|---|---|---|---|
| 메시지 보내기 | `MessengerService.send` | 방 참여자 전원 | 그 방 | |
| 첨부 보내기 | `MessengerService.sendAttachment` | 방 참여자 전원 | 그 방 | |
| 메시지 수정 | `MessengerService.editMessage` | 방 참여자 전원 | 그 방 | |
| 메시지 삭제 | `MessengerService.deleteMessage` | 방 참여자 전원 | 그 방 | 관리자가 남의 방 메시지를 지우면 관리자 본인은 참여자가 아니라 신호를 받지 않는다. 관리자 화면은 삭제 응답으로 이미 갱신되므로 문제없다 |
| STAR Bot 알림 | `MessengerService.sendBotMessage` | 받는 사람 | 봇 방 | |
| 새 1:1 방 | `MessengerService.openDirectRoom` | 두 사람 | 그 방 | 방이 **새로 만들어졌을 때만**. 기존 방을 돌려줄 때는 보내지 않는다 |
| 상단 고정 | `MessengerService.setPinned` | 본인 | null | |
| 읽음 위치 전진 | `MessengerService.listMessages` | 방 참여자 전원 | 그 방 | 같은 사람의 **다른 탭** 배지와, 보낸 사람 화면의 **읽음 표시 숫자**(`unreadBy`)를 맞추기 위한 신호다. 읽은 위치는 메시지 창 ETag 에도 들어가므로 상대가 읽으면 보낸 사람의 재조회가 200 으로 새 창을 받고, 아무도 안 읽었으면 304 다. **실제로 전진했을 때만** 보낸다. 무조건 보내면 "신호, 재조회, 읽음 갱신, 신호"가 되풀이된다 |
| 공지 게시·수정·삭제 | `announceNotice`, `updateNotice`, `retractNotice` | 연결된 직원 전원 | 공지 방 | `broadcast: true` |
| 알림 카드에서 휴가 알림을 다 읽음 | `MessengerService.onLeaveNotificationsRead` | 본인 | 봇 방 | 다른 탭의 봇 방 배지를 맞춘다 |

구현:
- 보내기·첨부·수정·삭제가 **공지 방**에서 일어나면(관리자가 공지 방에 직접 쓴 메시지) 참여자를 조회하지 않고 연결된 직원 전원에게 `broadcast: true`로 보낸다. 공지 방 참여자는 사실상 직원 전원이라 요청이 한꺼번에 몰리지 않게 한다. 한곳(`MessengerService.publishRoomChanged`)에서 판단한다.
- 상단 고정은 값이 실제로 바뀔 때만 보낸다.
- 알림 카드에서 휴가 알림을 다 읽었을 때의 신호는 봇 방 번호를 따로 읽지 않도록 `roomId: null`(목록 수준)로 보낸다. 받는 쪽은 배지와 목록을 다시 읽으므로 목적이 같다. 봇 방 읽음 위치가 실제로 움직였을 때만 보낸다.

### 5.2 `notifications`

| 변화 | 위치 | 받는 사람 | 비고 |
|---|---|---|---|
| 휴가 신청 | `LeaveService.request` (새 이벤트) | 본인, 같은 부서 팀장, 관리자 전원 | `broadcast: true` |
| 휴가 취소 | `LeaveService.cancel` (새 이벤트) | 본인, 같은 부서 팀장, 관리자 전원 | `broadcast: true` |
| 1차 승인, 최종 승인, 반려 | `LeaveDecidedEvent` | 본인, 같은 부서 팀장, 관리자 전원 | `broadcast: true`. 알림 카드 INSERT(`LeaveDecisionNotifier`)와 봇 메시지가 같은 트랜잭션에 있으므로 커밋 뒤 한 번만 보낸다 |
| 알림 읽음 | `NotificationService.markRead`, `markAllRead`, `markLeaveRead` | 본인 | 다른 탭용 |

단계와 무관하게 셋 모두에게 보낸다. 재조회라 넉넉히 보내도 해가 없다.

구현: 기존 `findUsersByRoleAndDepartment`, `findUsersByRole`은 사용자 정보 전체를 읽는 쿼리 두 번이라, id만 읽는 `UserRoleRepository.findLeaveWatcherIds(department)`(관리자 전원 + 그 부서 팀장) 한 번으로 바꿨다. 휴가 코드에 받는 사람 계산을 넣지 않도록 `LeaveStreamNotifier`가 `LeaveChangedEvent`와 `LeaveDecidedEvent`를 받아 계산한다. 알림 읽음은 실제로 읽음 처리된 것이 있을 때만 보낸다.

### 5.3 새로 만든 것 (2단계)

- `ChatRoomMemberRepository.findUserIdsByRoomId(roomId)`: 방 참여자 id 목록, 쿼리 1
- `UserRoleRepository.findLeaveWatcherIds(department)`: 휴가 알림 카드를 함께 보는 사람 id, 쿼리 1
- `UserRepository.touchLastSeenAll(userIds, at, staleBefore)`: 연결된 사람 접속 시각을 UPDATE 한 번으로
- `LeaveChangedEvent(requesterId, department)`: 신청·취소 때 발행
- `IntranetStreamEvent(type, recipientIds, allStaff, roomId, broadcast)`: 트랜잭션 안에서 받는 사람까지 계산해 발행
- `IntranetStreamPublisher`: `@TransactionalEventListener(phase = AFTER_COMMIT, fallbackExecution = true)`로 받아 전송. 전송 실패는 로그만 남긴다(이미 저장된 작업이 오류로 보이지 않게)
- `LeaveStreamNotifier`: 휴가 이벤트를 알림 카드 신호로 바꾼다
- `StreamPresenceUpdater`: 유지 신호 주기로 연결된 사용자의 접속 시각을 갱신한다
- `IntranetStreamRegistry.connectedUserIds()`: 연결 관리가 채팅 코드를 직접 부르지 않도록 연결 목록만 내준다

---

## 6. 인증

1. 브라우저가 `POST /api/intranet/stream/ticket`을 부른다. 기존 JWT 필터가 잠금과 비밀번호 변경까지 검사한다. 응답은 `{"ticket":"...","expiresInSeconds":30}`.
2. `GET /api/intranet/stream?ticket=...`으로 연결한다.
3. `StreamTicketFilter`가 `JwtAuthenticationFilter` 뒤에서 이 경로의 GET만 처리한다. 티켓을 원자적으로 꺼내 삭제하고, 발급 때 저장한 userId, username, 역할로 인증을 세운다. 연결 순간 잠금 상태를 한 번 더 확인한다. 같은 요청이 `/error`로 다시 들어오면 요청 속성에 남긴 사용자를 다시 쓴다(티켓은 이미 소모됨).
4. 이후에는 기존 `/api/intranet/**` 직원 권한 규칙이 그대로 적용된다.
   - `SseEmitter`는 응답을 비동기로 이어 쓰므로 비동기 재진입(`DispatcherType.ASYNC`)이 생긴다. 최초 요청에서 권한 검사를 마쳤고 티켓으로 인증을 다시 세울 수 없으므로 `SecurityConfig`에서 ASYNC 재진입은 통과시킨다.
5. 티켓 저장소는 서버 메모리(`ConcurrentHashMap`)이고, 발급할 때 만료된 것을 정리한다. 서버가 한 대라 충분하다.
6. 티켓이 주소에 실린다. 백엔드 접근 로그는 이미 `/api/intranet/**`를 제외하고 있고, nginx 스트림 경로만 접근 로그를 끈다.

---

## 7. 연결 수명

- `new SseEmitter(30분)`로 만들고, 연결 즉시 `: connected`를 보낸다. `SseEmitter`의 제한 시간은 그 요청의 비동기 제한 시간이 되므로 서버 전역 비동기 설정은 바꾸지 않는다.
- 사용자당 연결은 최대 10개. 넘으면 가장 오래된 연결을 서버가 닫는다(정상 종료). 브라우저 두 개에 탭을 여러 개 열어도 충분하다.
- **붐빌 때 수명 연장**: 연결이 `intranet.stream.busy-connections`(기본 50) 이상이면 그 뒤에 여는 연결의 수명을 `intranet.stream.busy-max-age-ms`(기본 2시간)로 준다. 30분마다 전원이 다시 붙어 전체를 다시 읽는 비용이 사람 수에 비례해 커지므로, 사람이 늘면 재연결 자체를 줄인다. 상태가 바뀔 때 로그를 남기고, 현황 로그에 현재 수명과 붐빔 여부를 함께 적는다.
- 현황 로그(5분 주기)에는 전송 대기열 상태도 붙는다: 스레드별 대기 중인 신호 수와, 대기열이 차서 요청 스레드가 직접 보낸 누적 횟수. 대기 수가 계속 0이 아니거나 밀림이 늘면 `intranet.stream.sender-threads`를 늘린다.
- 25초마다 모든 연결에 `alive`(주기를 실은 이벤트)를 보내고 실패한 연결을 제거한다. `@EnableScheduling` 설정을 새로 추가한다.
- 같은 주기에 연결된 사용자의 접속 시각을 갱신한다. `touchLastSeen`의 30초 쓰기 제한을 재사용하도록 공개 메서드를 하나 둔다. 사용자당 약 50초에 한 번 DB에 쓴다.
  - 구현: 사용자마다 UPDATE를 보내면 연결 수만큼 쓰기가 늘어나므로, 30초 제한을 통과한 사람만 모아 `touchLastSeenAll` UPDATE 한 번으로 쓴다(`MessengerService.touchLastSeenOfConnected`). 연결 관리는 연결 목록만 내주고, 채팅 쪽 `StreamPresenceUpdater`가 받아 갱신한다. 폴링 쪽 갱신은 그대로라 두 경로가 같은 30초 제한을 공유한다.
- 한 연결에 유지 신호와 이벤트가 동시에 쓰일 수 있어 연결마다 잠금으로 순서를 지킨다. `SseEmitter.send`는 동시 호출에 안전하지 않다.
- `UserService.lockUser`, `deleteUser` 때, 그리고 `revokeRole`로 직원·관리자 권한이 하나도 남지 않을 때 그 사람의 연결을 모두 `bye(revoked)`로 닫는다. 트랜잭션이 커밋된 뒤에만 닫아 롤백된 작업으로 연결이 끊기지 않게 한다.
- **종료 처리**: 백엔드가 내려갈 때 열린 연결을 모두 `bye(shutdown)` 뒤 `complete()`로 닫는다. `@PreDestroy`는 Tomcat이 이미 멈춘 뒤라 `bye`가 닿지 않으므로, 웹 서버 정지보다 먼저 오는 `ContextClosedEvent`에서 처리한다. 그래야 재배포 때 브라우저가 TCP 끊김을 기다리지 않고 바로 재연결한다.
- 전송은 전용 스레드 여러 개(`IntranetStreamPublisher`, 기본 4개)가 맡는다. 공지처럼 전원에게 가는 신호는 연결 수만큼 쓰기가 일어나므로, 글을 쓴 사람의 요청이 그 쓰기를 기다리지 않게 한다. 신호는 받는 사람마다 따로 보내고, 받는 사람의 번호로 스레드를 정한다. 같은 사람의 신호는 늘 같은 스레드로 가서 순서가 유지되고, 응답을 읽지 못하는 연결 하나가 쓰기를 붙잡아도 그 스레드에 배정된 사람들만 늦어진다. 스레드마다 대기열(1000)이 차면 부른 쪽이 직접 보내 신호를 버리지 않는다.

---

## 8. 프론트 구조

- `frontend/src/lib/intranetStream.ts`: 탭당 하나인 연결 관리자. `start()`, `stop()`, 연결 상태 구독만 제공한다. 신호는 아래 창 이벤트로 흘려보낸다(D13).
  - `chat` → 새 창 이벤트 `chat-changed` (detail에 `roomId`)
  - `notifications` → 기존 `notifications-changed`와 `leave-approvals-changed`
  - `attendance` → 새 창 이벤트 `attendance-changed` (근태 화면이 듣는다)
  - 연결됨(`open`) → 위 이벤트를 모두 한 번씩 발생시켜 끊긴 동안 놓친 변화를 메운다
- 연결 조건은 지금 폴링과 같다. 직원·관리자 로그인 상태에서 인트라넷 화면일 때만 연결하고, 로그아웃하거나 벗어나면 닫는다.
- 재연결(D16)
  - 서버가 정상 종료한 경우(30분 제한, 재배포, 연결 수 초과): 0~2초 무작위로 흩어 새 티켓을 받아 재연결하고 간격을 초기화한다. 재배포는 모든 탭을 같은 순간에 닫으므로 그대로 두면 전원이 같은 순간에 몰린다. 연결 수 초과로 닫힌 탭은 재시도하지 않고 "다른 탭이 많아 알림을 멈췄습니다"만 표시한다. 서버는 종료 직전 `event: bye` + `data: {"reason":"timeout|shutdown|limit|revoked"}`를 보내 구분한다.
  - 계정 잠금·삭제·권한 회수(`revoked`): 재연결하지 않는다. 다음 API 호출이 401/403으로 로그인 흐름을 탄다.
  - 오류로 끊긴 경우: 연결을 닫고 1, 2, 4, 8, 16, 30초 간격(±20% 무작위)으로 새 티켓을 받아 다시 연결한다. 티켓이 1회용이라 브라우저 자동 재시도는 쓰지 않는다.
- 구독자별로 300ms 안에 온 신호는 묶어 재조회를 한 번만 한다. `broadcast` 신호는 여기에 0~1초 무작위 지연을 더한다(D14).
- 소비 화면
  - `IntranetChatButton`: `chat-changed`가 오면 배지 재조회. 알림음 규칙은 그대로.
  - `IntranetChatPanel`: `chat-changed`가 오면 목록 재조회, `roomId`가 열린 방이면 메시지 재조회.
  - `NotificationCard`: 변경 없음. 기존 창 이벤트로 이미 다시 읽는다.
- 폴링 간격은 연결되어 있으면 D8의 대비 간격, 끊겨 있으면 지금 간격.
- 탭이 숨겨져도 연결은 유지한다. 숨긴 탭에서 `chat-changed`가 오면 배지만 다시 읽어 알림음을 내고(D15), 목록과 메시지 재조회는 다시 보일 때 한 번 한다(`usePoll` 기존 동작).

구현(4단계, `frontend/src/lib/intranetStream.ts`): 연결 관리자만 만들고 화면에는 아직 붙이지 않았다(5단계). 설계와 달라진 점:
- `chat-changed`의 detail은 `{ roomIds: number[] }`다. 300ms 묶기로 여러 방의 신호가 한 번에 나갈 수 있어서다. 빈 목록은 목록 수준 변화다. 받는 쪽 편의로 `onChatChanged(listener)`를 둔다.
- 묶기는 화면마다가 아니라 연결 관리자에서 한다(알림 카드를 고치지 않기 위해). 개인 신호와 `broadcast` 신호는 따로 묶어, 공지와 같은 때 온 개인 메시지가 늦춰지지 않게 한다.
- 첫 연결 때는 전체 재조회를 내지 않는다. 화면이 방금 읽었기 때문이다. 재연결(정상 종료·오류 모두) 때만 내고, 재배포 뒤에는 전원이 함께 붙으므로 `broadcast`처럼 0~1초 흩어서 낸다.
- 티켓 요청이 401(재발급도 실패)이나 403이면 `stopped`로 멈춘다. 네트워크 오류·5xx는 오류 간격으로 다시 시도한다.
- 정상 종료(`timeout`·`shutdown`)라도 연결된 지 5초가 안 됐으면 즉시 재연결하지 않고 오류 간격을 둔다. 닫기와 연결이 빠르게 되풀이되지 않게 하기 위해서다.
- 조용히 죽은 연결(절전에서 깨어남, 중간 장비의 소켓 정리)은 `alive`가 끊기는 것으로 알아챈다. 마지막으로 무엇이든 받은 뒤 `everyMs`의 세 배에 5초를 더한 시간이 지나면 연결을 닫고 0~2초 흩어서 다시 붙는다. 기준을 세 주기로 잡은 것은 작업 지연이나 네트워크 흔들림으로 멀쩡한 연결을 끊지 않기 위해서다. 네트워크 복구(`online`) 이벤트가 오면 기다리던 재연결을 바로 하거나 연결을 새로 맺고, 남는 구간은 대비 폴링(D8)이 메운다.
- 상태는 `idle`, `connecting`(연결 중·재연결 대기), `open`, `limited`, `stopped`. `getStatus`/`subscribe`는 5단계에서 `useSyncExternalStore`로 쓴다.

구현(5단계): 화면에 붙였다.
- 연결은 앱에 늘 붙어 있는 `IntranetChatButton`이 연다(`useIntranetStreamConnection(active, userId)`). 직원·관리자가 인트라넷 화면에 있을 때만 열고, 벗어나거나 로그아웃하면 닫고, 계정이 바뀌면 새로 연다.
- `usePoll`은 `refresh({ evenIfHidden })`를 돌려준다. 간격이 바뀌면 곧바로 다시 읽지 않고 기다리던 예약만 새 간격으로 다시 잡는다. 연결이 붙거나 끊길 때마다 요청이 한 번씩 더 나가지 않게 하기 위해서다.
- 버튼: 패널이 닫혀 있으면 `chat-changed`에 배지를 숨긴 탭에서도 바로 읽어 알림음을 낸다(D15). 패널이 열려 있으면 패널이 목록을 다시 읽어 알려 주고, 숨긴 탭일 때만 버튼이 배지를 직접 읽는다.
- 패널: 목록 화면은 모든 `chat-changed`에 목록을 다시 읽는다. 방 화면은 신호에 그 방 번호가 있거나 방 번호가 빈 목록(재연결 뒤 전체 재조회·상단 고정)일 때 메시지를 다시 읽는다. 숨긴 탭이면 다시 보일 때 읽는다.
- 알림 카드: 설계에는 "변경 없음"이었지만 D8의 5분 대비 간격을 적용하려고 간격 읽기만 연결 상태에 따라 30초 또는 5분으로 바꿨다. 신호는 기존 창 이벤트로 받는다.
- `limited`면 패널 목록 위에 "다른 탭이 많이 열려 있어 이 탭의 실시간 알림을 멈췄습니다" 안내를 한 줄 띄운다. 채팅은 원래 간격 폴링으로 계속 된다.

---

## 9. 인프라

- **nginx** (`deploy/nginx.conf`): `location = /api/intranet/stream`을 `/api/` 블록과 같은 resolver, `$backend` 변수, 전달 헤더로 추가하고 다음을 넣는다.
  ```nginx
  proxy_http_version 1.1;
  proxy_set_header Connection "";
  proxy_buffering off;
  proxy_cache off;
  chunked_transfer_encoding off;
  proxy_read_timeout 1h;
  gzip off;
  access_log off;
  ```
  `Connection ""`는 업스트림 연결을 keep-alive로 유지하고, `chunked_transfer_encoding off`는 일부 프록시 조합에서 생기는 지연을 막는다.

  구현(`7d6f3ba`): `chunked_transfer_encoding off`는 뺐다. 버퍼링을 끄면 청크 전송 그대로도 즉시 흐르고, 끄면 길이를 모르는 응답이라 앞단 Caddy와의 연결이 응답마다 닫히는 방식으로 바뀐다. 운영에서 지연이 보일 때만 추가한다. 나머지 지시어는 위와 같고, 반영 전 운영 서버에서 `nginx:1.27-alpine`으로 `nginx -t`를 통과했다.
- **Spring 응답 헤더**: `Cache-Control: no-cache`, `X-Accel-Buffering: no`.
- **Caddy**: `text/event-stream` 응답은 기본으로 즉시 흘려보낸다. 3단계에서 운영 확인한다.

  구현(3단계 운영 확인, 2026-09-15): Caddy → nginx → Spring 경로에서 확인했다.
  - 티켓 없음·틀린 티켓은 401 (백엔드까지 도달)
  - 스트림 요청은 nginx 접근 로그에 남지 않음 (티켓 미기록)
  - 두 직원 계정으로 `:connected`가 약 0.7초에 도착 (버퍼링 없음), 메시지 전송 뒤 상대 연결에 해당 방의 `event:chat`만 도착
  - `:ping`이 25초 간격으로 계속 도착 (프록시가 긴 연결을 끊지 않음)
  - 재배포 뒤 즉시 재접속은 프론트가 붙는 5단계에서 확인한다 (3단계에는 재접속하는 쪽이 없다)
- **로컬 개발**: Vite 프록시(`/api`)가 스트림을 그대로 넘긴다. 로컬은 HTTP/1.1이라 브라우저의 호스트당 동시 연결 6개 제한이 있으니 탭은 서너 개까지만 열어 검증한다. 운영은 Caddy가 HTTP/2라 해당 없음.

---

## 10. 테스트 영향

### 백엔드

- **실제 포트 테스트 기반 추가**: MockMvc는 `SseEmitter` 응답을 기다리지 않는다. `@SpringBootTest(webEnvironment = RANDOM_PORT)`와 `RestClient`(또는 `java.net.http.HttpClient`)로 스트림을 실제로 읽는 테스트 클래스를 하나 만든다. 프로젝트에 이런 테스트가 없어 기반 작업이 1~2시간 든다.
- 새로 작성
  - MockMvc: 티켓 발급, 만료, 재사용 거절, 티켓 없이 401, 직원 아닌 계정 403
  - 실제 포트: 연결 후 `ping` 수신, 메시지를 보내면 상대 연결에 `chat` 도착, 롤백되면 미전송, 다른 방 참여자에게는 안 감, 공지는 연결된 직원 전원, 계정 잠금 시 `bye` 뒤 종료, 사용자당 10개 제한
  - 단위: 레지스트리의 유지 신호 실패 시 정리, 종료 훅이 모든 연결을 닫음
- 수정
  - `MessengerQueryCountTest`: 보내기 상한에 참여자 조회 1 반영. "폴링에는 알림 쿼리가 없어야 한다"는 그대로 통과해야 한다.

### 프론트

- 새로 작성: 가짜 `EventSource`로 연결, 신호가 창 이벤트로 나감, `bye` 사유별 재연결 구분, 오류 재연결 간격, 연결 시 전체 재조회, 로그아웃 종료, 300ms 묶기, `broadcast` 지연
- 수정: `IntranetChatButton.test.tsx`, `IntranetChatPanel.test.tsx`에 스트림 모듈 모의를 넣는다. 기본은 끊김 상태로 두어 기존 폴링 테스트를 유지하고, 연결 상태와 숨긴 탭 알림음 테스트를 추가한다. `NotificationCard.test.tsx`는 변경 없음.

---

## 11. 범위 밖

- 백엔드 여러 대 운영. 티켓과 연결이 서버 메모리에 있어 Redis 같은 중계가 필요하다.
- 메시지 내용 직접 전송, 입력 중 표시 (읽음 표시는 신호 → 재조회로 구현했다. 메시지 창에 `unreadBy` 가 실려 온다)
- 모바일 푸시, 브라우저 알림 권한

---

## 12. 위험과 대응

| 위험 | 대응 | 확인 단계 |
|---|---|---|
| nginx 버퍼링으로 운영에서만 지연 | 스트림 전용 location, 응답 헤더 | 3 |
| 재배포 때 전원 끊김 | 종료 훅으로 즉시 닫고 `bye`, 즉시 재연결과 전체 재조회, 끊긴 동안 기존 간격 폴링 | 3, 5 |
| 전원 대상 신호로 요청 몰림 | `broadcast` 신호는 0~1초 무작위 지연 | 5 |
| 읽음 신호 되풀이 | 실제 전진 시에만 발행, 클라이언트 300ms 묶기 | 2, 5 |
| 정상 종료를 오류로 보고 재연결이 늦어짐 | `bye` 사유로 구분, 정상 종료는 즉시 재연결 | 4, 5 |
| 죽은 연결 누적 | 유지 신호 실패 시 제거, 사용자당 10개 제한 | 1 |
| 온라인 표시 멈춤 | 유지 신호마다 접속 시각 갱신 | 2 |
| 동시 전송 오류 | 연결별 잠금 | 1 |
| 티켓 노출 | 30초 1회용, 백엔드 접근 로그 제외 확인, nginx 접근 로그 끔 | 1, 3 |
| 스트림을 테스트로 못 잡음 | 실제 포트 테스트 기반 | 1 |

---

## 13. 단계별 작업

| 단계 | 내용 | 시간 | 완료 기준 |
|---|---|---|---|
| 1 | 백엔드 연결 기반: 레지스트리(잠금·제한·종료 훅), 티켓, 필터, 스트림 API, 유지 신호, `bye`, 잠금 시 종료, 실제 포트 테스트 기반, 테스트 | 8~11h | 로컬 `curl -N`에 25초마다 ping, 백엔드를 끄면 `bye` 뒤 즉시 종료 |
| 2 | 발행: 스트림 이벤트와 전송기, 채팅 10곳(조건 포함), 알림 4곳, 휴가 신청·취소 이벤트, 참여자 쿼리, 접속 시각, 테스트 | 9~12h | 메시지를 보내면 상대 curl에 1초 안에 `event: chat` |
| 3 | nginx 설정, 1차 배포, 운영 curl 검증 | 2~3h | 운영에서 ping과 chat이 즉시 도착, 재배포 뒤 즉시 재접속 |
| 4 | 프론트 연결 관리자(창 이벤트 방식), 재연결 구분, 묶기·지연, 테스트 | 4~5h | 단위 테스트 통과, 화면 변화 없음 |
| 5 | 채팅 버튼·패널 연결, 숨긴 탭 알림음, 폴링 간격 전환, 기존 테스트 수정, 2차 배포 | 6~8h | 아래 체크리스트 통과 |
| 6 | 관찰과 정리: 연결 수 로그, 대비 폴링 완화, 이 문서에 결과 기록 | 2~3h | 하루치 운영 로그 이상 없음 |

**합계 31~42시간.** 각 단계는 커밋 하나로 묶는다.

구현(6단계, 관찰): `IntranetStreamRegistry.logStats`가 5분(`intranet.stream.stats-log-ms`)마다 현황을 한 줄 남긴다. 사용자·연결 수, 그 사이 최대 연결 수, 새 연결, 끝난 이유별 수(30분 제한·서버 종료·개수 초과·권한 회수·브라우저 끊김)를 적는다. 연결도 오간 것도 없으면 남기지 않는다. 한 연결은 처음 끝난 이유 하나로만 센다(서버가 bye로 닫은 뒤 오는 컨테이너 완료 알림을 끊김으로 다시 세지 않게). 개수 초과로 닫을 때는 사용자 id와 함께 바로 한 줄 남긴다. 운영에서는 `docker logs company-cms-backend-1 | grep "인트라넷 스트림"`으로 본다.

### 5단계 운영 체크리스트

- [x] 다른 계정의 브라우저 두 개로 메시지를 보내면 1초 안에 상대 화면에 표시
- [ ] 관리자가 공지를 올리면 직원 배지가 즉시 증가하고, 직원들의 재조회가 1초 안에 흩어져 들어옴
- [x] 휴가 신청 시 팀장·관리자 알림 카드에 즉시 표시
- [ ] 승인 시 신청자의 STAR Bot 방과 알림 카드에 즉시 표시
- [x] 재배포 중 `bye`로 끊긴 뒤 즉시 재연결, 그 사이 보낸 메시지 표시
- [ ] 30분 넘게 켜 둔 탭이 제한 시간 뒤 끊김 없이 이어 받음
- [x] 다른 창에서 일하는 동안 새 메시지 알림음이 남
- [ ] 온라인 표시 정상
- [ ] 계정을 잠그면 그 사람의 스트림이 즉시 종료

운영 확인(2026-09-15, `4438f60` 배포 뒤): 체크한 항목은 서로 다른 직원 계정 두 개로 확인했다. 함께 확인한 것:
- 개발자 도구에서 티켓 발급 뒤 `stream`(eventsource)이 바로 연결되고 2분 넘게 끊기지 않았다. EventStream 탭에 메시지는 `chat`, 휴가 신청은 `notifications`로 찍혔다.
- 연결이 붙은 뒤 `unread`가 4초마다 나가지 않았다(2분 넘는 동안 창 포커스 등으로 한 번만 더 나감). 연결되는 순간의 추가 요청도 없었다.
- 재배포(`72df4f1`, 23:27~23:29) 때: 연결이 끊긴 동안 배지·알림 카드가 원래 간격으로 폴링했고, 백엔드가 뜬 뒤 새 티켓으로 다시 붙어 전체를 한 번 다시 읽었다. 여러 번 실패한 뒤라 재시도 간격이 늘어나 있어 다시 붙기까지 10~20초 걸렸다(그동안 폴링이 메워 데이터는 놓치지 않음). 재시도 대기 중 다른 API 요청이 성공하면 바로 다시 붙는 개선은 관찰 결과와 함께 판단한다.
- 현황 로그 첫 줄(23:34:05): 사용자 1명·연결 1개(최대 1개), 새 연결 1, 끊김 0.
- 확인하지 않은 항목(공지 방송, 승인 알림, 30분 제한, 온라인 표시, 계정 잠금)은 6단계 관찰 기간에 확인한다.

---

## 14. 되돌리기

- 1~3단계: 프론트가 쓰지 않으므로 그대로 두어도 무해하다. 필요하면 해당 커밋을 되돌린다.
- 5단계에서 문제가 생기면 5단계 커밋만 되돌린다. 폴링으로 돌아가고, 서버 스트림은 남아 있어도 무해하다.
