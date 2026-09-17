import { ApiError, apiJson } from "../api/client";
import { LEAVE_APPROVALS_CHANGED_EVENT } from "../api/leaves";
import { announceNotificationsChanged } from "../api/notifications";

// 인트라넷 실시간 신호 연결 (docs/sse-migration.md 8절). 탭마다 하나를 두고 여러 화면이 함께 쓴다.
//  - 서버는 "무엇이 바뀌었는지" 신호만 보내고, 화면은 기존 조회 API 로 다시 읽는다.
//  - 신호는 창 이벤트로 흘려보낸다: chat → chat-changed, notifications → notifications-changed + leave-approvals-changed,
//    attendance → attendance-changed (출퇴근·초과 근무·18:00 자동 퇴근).
//    알림 카드는 이미 뒤의 두 이벤트를 듣고 있어 고칠 것이 없다.
//  - 티켓이 1회용이라 EventSource 의 자동 재연결은 쓰지 않는다. 끊기면 직접 닫고 새 티켓으로 다시 연결한다.

export const CHAT_CHANGED_EVENT = "chat-changed";
// 본인 근태 기록이 바뀜. 근태 화면이 오늘 근태와 월별 표를 다시 읽는다
export const ATTENDANCE_CHANGED_EVENT = "attendance-changed";

// 바뀐 방 번호들. 빈 목록이면 목록 수준 변화(상단 고정 등)라 배지와 목록만 다시 읽으면 된다
export interface ChatChangedDetail {
  roomIds: number[];
}

// idle: 시작 전·stop() 뒤 / connecting: 연결 중이거나 재연결 대기 / open: 연결됨
// limited: 탭이 너무 많아 서버가 닫음(재연결 안 함) / stopped: 로그아웃·권한 없음·계정 잠금(재연결 안 함)
export type StreamStatus = "idle" | "connecting" | "open" | "limited" | "stopped";

export interface IntranetStream {
  start(): void;
  stop(): void;
  getStatus(): StreamStatus;
  subscribe(listener: () => void): () => void;
}

export interface IntranetStreamDeps {
  requestTicket: () => Promise<string>;
  openEventSource: (url: string) => EventSource;
  random: () => number;
}

// 오류로 끊겼을 때 다시 연결하기까지 기다리는 시간. 각 값에 ±20% 무작위를 더해 모두가 같은 순간 몰리지 않게 한다
export const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 16000, 30000];
// 이 시간 안에 온 신호는 묶어서 한 번만 알린다 (보내기 직후 읽음 신호가 이어 오는 경우 등)
export const BATCH_MS = 300;
// 여러 사람에게 동시에 간 신호(broadcast)는 여기에 0~1초를 무작위로 더 늦춘다 (공지 한 건에 전원이 같은 순간 조회하지 않게)
export const BROADCAST_SPREAD_MS = 1000;
// 정상 종료(bye)를 받아도, 연결된 지 이만큼이 안 됐으면 즉시 재연결하지 않고 오류처럼 간격을 둔다 (닫기·연결이 빠르게 되풀이되지 않게)
export const MIN_OPEN_FOR_IMMEDIATE_RECONNECT_MS = 5000;
// 정상 종료 뒤 곧바로 붙을 때 0~2초를 무작위로 기다린다. 재배포는 모든 탭을 같은 순간에 닫으므로,
// 그대로 두면 전원이 같은 순간에 티켓 발급과 연결을 요청한다
export const IMMEDIATE_RECONNECT_SPREAD_MS = 2000;
// 서버 유지 신호(alive)를 이만큼 놓치면 죽은 연결로 본다. 서버가 보내는 주기를 신호에 실어 주므로 그 값을 쓴다.
// 절전에서 깨어났거나 중간 장비가 소켓을 조용히 정리한 경우, 브라우저는 끊긴 줄 모르고 그대로 있는다
export const STALE_AFTER_MISSED_ALIVE = 3;
// 주기가 정확히 맞아떨어지지 않아도(작업 지연, 네트워크 흔들림) 멀쩡한 연결을 끊지 않도록 두는 여유
export const STALE_SLACK_MS = 5000;
// 첫 유지 신호가 오기 전에 쓸 기본 주기 (서버 기본값과 같다)
export const DEFAULT_ALIVE_EVERY_MS = 25_000;

interface PendingSignals {
  roomIds: Set<number>;
  chat: boolean;
  notifications: boolean;
  attendance: boolean;
}

function emptySignals(): PendingSignals {
  return { roomIds: new Set(), chat: false, notifications: false, attendance: false };
}

function announce(signals: PendingSignals): void {
  if (signals.chat) {
    window.dispatchEvent(
      new CustomEvent<ChatChangedDetail>(CHAT_CHANGED_EVENT, { detail: { roomIds: [...signals.roomIds] } }),
    );
  }
  if (signals.notifications) {
    announceNotificationsChanged();
    window.dispatchEvent(new Event(LEAVE_APPROVALS_CHANGED_EVENT));
  }
  if (signals.attendance) {
    window.dispatchEvent(new Event(ATTENDANCE_CHANGED_EVENT));
  }
}

// 신호를 모았다가 정해진 지연 뒤 한 번에 알린다. 첫 신호가 올 때 타이머를 잡고, 그 사이 온 신호는 합친다
function createBatch(delay: () => number) {
  let pending = emptySignals();
  let timer: number | null = null;
  return {
    add(update: (signals: PendingSignals) => void) {
      update(pending);
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        const signals = pending;
        pending = emptySignals();
        announce(signals);
      }, delay());
    },
    clear() {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      pending = emptySignals();
    },
  };
}

function parseJson(data: unknown): Record<string, unknown> | null {
  if (typeof data !== "string") return null;
  try {
    const value: unknown = JSON.parse(data);
    return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function createIntranetStream(deps: IntranetStreamDeps): IntranetStream {
  let status: StreamStatus = "idle";
  const listeners = new Set<() => void>();
  let source: EventSource | null = null;
  // start·stop·재연결마다 올린다. 늦게 끝난 티켓 요청이 이미 끝난 연결 시도를 되살리지 않게 비교한다
  let generation = 0;
  let retryTimer: number | null = null;
  let retryIndex = 0;
  let openedAt = 0;
  // 서버가 알려 준 유지 신호 주기와, 그만큼 조용하면 다시 붙게 하는 타이머
  let aliveEveryMs = DEFAULT_ALIVE_EVERY_MS;
  let staleTimer: number | null = null;
  // 한 번이라도 연결됐었는지. 재연결 때만 전체를 다시 읽는다 (첫 연결 때는 화면이 방금 읽었다)
  let everOpened = false;

  const normalBatch = createBatch(() => BATCH_MS);
  const broadcastBatch = createBatch(() => BATCH_MS + deps.random() * BROADCAST_SPREAD_MS);

  function setStatus(next: StreamStatus) {
    if (status === next) return;
    status = next;
    listeners.forEach((listener) => listener());
  }

  function closeSource() {
    clearStale();
    if (source) {
      source.onopen = null;
      source.onerror = null;
      source.close();
      source = null;
    }
  }

  function clearStale() {
    if (staleTimer !== null) window.clearTimeout(staleTimer);
    staleTimer = null;
  }

  // 무엇이든 받을 때마다 다시 잰다. 유지 신호를 연달아 놓치면 연결이 살아 있다고 믿을 수 없다
  function armStale() {
    clearStale();
    staleTimer = window.setTimeout(() => {
      staleTimer = null;
      closeSource();
      // 서버는 멀쩡한데 이 소켓만 죽었을 수 있다. 오류 간격까지 갈 것 없이 짧게 흩어서 다시 붙는다
      scheduleReconnect(deps.random() * IMMEDIATE_RECONNECT_SPREAD_MS);
    }, aliveEveryMs * STALE_AFTER_MISSED_ALIVE + STALE_SLACK_MS);
  }

  function clearRetry() {
    if (retryTimer !== null) window.clearTimeout(retryTimer);
    retryTimer = null;
  }

  // 연결을 끝내고 다시 시도하지 않는다 (limited/stopped/idle)
  function halt(next: StreamStatus) {
    generation++;
    closeSource();
    clearRetry();
    window.removeEventListener("online", onOnline);
    setStatus(next);
  }

  // 재연결을 delay 뒤로 미룬다. 기다리는 동안은 connecting 이고, stop() 이나 다음 예약이 취소한다
  function scheduleReconnect(delay: number) {
    clearRetry();
    setStatus("connecting");
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      void connect();
    }, delay);
  }

  function scheduleRetry() {
    const base = RETRY_DELAYS_MS[Math.min(retryIndex, RETRY_DELAYS_MS.length - 1)];
    retryIndex++;
    scheduleReconnect(base * (0.8 + deps.random() * 0.4));
  }

  function reconnectNow() {
    clearRetry();
    closeSource();
    void connect();
  }

  function onOnline() {
    // 네트워크가 돌아왔다. 재연결을 기다리는 중이면 바로 시도하고, 연결돼 있다고 믿는 중이면
    // 절전 등으로 조용히 죽었을 수 있으니 새로 연결한다 (유지 신호가 끊긴 것을 기다리지 않고 바로 확인한다)
    if (retryTimer !== null || source !== null) reconnectNow();
  }

  // 유지 신호. 나르는 내용은 없고, 연결이 살아 있다는 것과 다음 신호까지의 주기만 알려 준다
  function onAlive(event: MessageEvent) {
    const everyMs = parseJson(event.data)?.everyMs;
    if (typeof everyMs === "number" && everyMs > 0) aliveEveryMs = everyMs;
    armStale();
  }

  function onChat(event: MessageEvent) {
    armStale();
    const data = parseJson(event.data);
    if (!data) return;
    const roomId = typeof data.roomId === "number" ? data.roomId : null;
    const batch = data.broadcast === true ? broadcastBatch : normalBatch;
    batch.add((signals) => {
      signals.chat = true;
      if (roomId !== null) signals.roomIds.add(roomId);
    });
  }

  function onNotifications(event: MessageEvent) {
    armStale();
    const data = parseJson(event.data);
    if (!data) return;
    const batch = data.broadcast === true ? broadcastBatch : normalBatch;
    batch.add((signals) => {
      signals.notifications = true;
    });
  }

  // 근태 신호는 본인에게만 오므로 흩지 않고 바로 묶는다
  function onAttendance() {
    armStale();
    normalBatch.add((signals) => {
      signals.attendance = true;
    });
  }

  function onBye(event: MessageEvent) {
    const reason = parseJson(event.data)?.reason;
    closeSource();
    if (reason === "limit") {
      halt("limited");
    } else if (reason === "revoked") {
      halt("stopped");
    } else if (Date.now() - openedAt >= MIN_OPEN_FOR_IMMEDIATE_RECONNECT_MS) {
      // 30분 제한(timeout)·재배포(shutdown)는 오류가 아니다. 짧게 흩어서 바로 다시 붙는다.
      // 서버가 아직 내려가 있으면 티켓 요청이 실패해 오류 간격으로 넘어간다
      scheduleReconnect(deps.random() * IMMEDIATE_RECONNECT_SPREAD_MS);
    } else {
      scheduleRetry();
    }
  }

  async function connect() {
    const myGeneration = ++generation;
    setStatus("connecting");
    let ticket: string;
    try {
      ticket = await deps.requestTicket();
    } catch (error) {
      if (myGeneration !== generation) return;
      // 로그인이 풀렸거나(재발급도 실패) 직원이 아니면 다시 시도해도 소용없다
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        halt("stopped");
      } else {
        scheduleRetry();
      }
      return;
    }
    if (myGeneration !== generation) return;

    const next = deps.openEventSource(`/api/intranet/stream?ticket=${encodeURIComponent(ticket)}`);
    source = next;
    next.onopen = () => {
      if (source !== next) return;
      retryIndex = 0;
      openedAt = Date.now();
      armStale();
      setStatus("open");
      if (everOpened) {
        // 끊겨 있던 동안 놓친 변화를 메운다. 재배포 뒤에는 전원이 함께 재연결하므로 흩어서 읽는다
        broadcastBatch.add((signals) => {
          signals.chat = true;
          signals.notifications = true;
          signals.attendance = true;
        });
      }
      everOpened = true;
    };
    next.onerror = () => {
      if (source !== next) return;
      closeSource();
      scheduleRetry();
    };
    next.addEventListener("alive", onAlive);
    next.addEventListener("chat", onChat);
    next.addEventListener("notifications", onNotifications);
    next.addEventListener("attendance", onAttendance);
    next.addEventListener("bye", onBye);
  }

  return {
    start() {
      if (status === "connecting" || status === "open") return;
      retryIndex = 0;
      everOpened = false;
      window.addEventListener("online", onOnline);
      void connect();
    },
    stop() {
      normalBatch.clear();
      broadcastBatch.clear();
      halt("idle");
    },
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function onChatChanged(listener: (roomIds: number[]) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<ChatChangedDetail>).detail.roomIds);
  window.addEventListener(CHAT_CHANGED_EVENT, handler);
  return () => window.removeEventListener(CHAT_CHANGED_EVENT, handler);
}

// 앱 전체가 함께 쓰는 연결. 만들기만 하고 연결은 start() 때 시작한다 (5단계에서 인트라넷 화면에 붙인다)
export const intranetStream = createIntranetStream({
  requestTicket: async () =>
    (await apiJson<{ ticket: string }>("/intranet/stream/ticket", { method: "POST" })).ticket,
  openEventSource: (url) => new EventSource(url),
  random: Math.random,
});

export function onAttendanceChanged(listener: () => void): () => void {
  window.addEventListener(ATTENDANCE_CHANGED_EVENT, listener);
  return () => window.removeEventListener(ATTENDANCE_CHANGED_EVENT, listener);
}
