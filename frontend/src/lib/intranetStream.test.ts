import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import { LEAVE_APPROVALS_CHANGED_EVENT } from "../api/leaves";
import { NOTIFICATIONS_CHANGED_EVENT } from "../api/notifications";
import {
  ATTENDANCE_CHANGED_EVENT,
  BATCH_MS,
  CHAT_CHANGED_EVENT,
  type ChatChangedDetail,
  createIntranetStream,
  DEFAULT_ALIVE_EVERY_MS,
  IMMEDIATE_RECONNECT_SPREAD_MS,
  MIN_OPEN_FOR_IMMEDIATE_RECONNECT_MS,
  onChatChanged,
  STALE_AFTER_MISSED_ALIVE,
  STALE_SLACK_MS,
} from "./intranetStream";

// jsdom 에는 EventSource 가 없어 가짜로 대신한다. 테스트가 연결됨·신호·오류를 직접 일으킨다
class FakeEventSource {
  static instances: FakeEventSource[] = [];
  readonly url: string;
  onopen: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  closed = false;
  private readonly listeners = new Map<string, ((event: MessageEvent) => void)[]>();

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  close() {
    this.closed = true;
  }

  open() {
    this.onopen?.(new Event("open"));
  }

  fail() {
    this.onerror?.(new Event("error"));
  }

  emit(type: string, data: string) {
    this.listeners.get(type)?.forEach((listener) => listener(new MessageEvent(type, { data })));
  }
}

function latest(): FakeEventSource {
  return FakeEventSource.instances[FakeEventSource.instances.length - 1];
}

// 창 이벤트를 받은 순서대로 기록한다 ("chat:[1,2]", "notifications", "leave-approvals")
function recordAnnouncements() {
  const seen: string[] = [];
  const onChat = (event: Event) => seen.push(`chat:${JSON.stringify((event as CustomEvent<ChatChangedDetail>).detail.roomIds)}`);
  const onNotifications = () => seen.push("notifications");
  const onLeave = () => seen.push("leave-approvals");
  window.addEventListener(CHAT_CHANGED_EVENT, onChat);
  window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onNotifications);
  window.addEventListener(LEAVE_APPROVALS_CHANGED_EVENT, onLeave);
  const stop = () => {
    window.removeEventListener(CHAT_CHANGED_EVENT, onChat);
    window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onNotifications);
    window.removeEventListener(LEAVE_APPROVALS_CHANGED_EVENT, onLeave);
  };
  return { seen, stop };
}

const flush = () => vi.advanceTimersByTimeAsync(0);
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

let ticketCount = 0;
const requestTicket = vi.fn<() => Promise<string>>();
let random = 0.5;
let announcements: ReturnType<typeof recordAnnouncements>;

// 테스트가 끝나면 모두 멈춘다. 남겨 두면 창에 붙은 네트워크 복구 리스너가 다음 테스트에서 함께 반응한다
const streams: ReturnType<typeof createIntranetStream>[] = [];

function createStream() {
  const stream = createIntranetStream({
    requestTicket,
    openEventSource: (url) => new FakeEventSource(url) as unknown as EventSource,
    random: () => random,
  });
  streams.push(stream);
  return stream;
}

// 연결을 시작하고 연결됨까지 만든다
async function startOpen() {
  const stream = createStream();
  stream.start();
  await flush();
  latest().open();
  return stream;
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeEventSource.instances = [];
  ticketCount = 0;
  random = 0.5;
  requestTicket.mockReset();
  requestTicket.mockImplementation(async () => `t${++ticketCount}`);
  announcements = recordAnnouncements();
});

afterEach(() => {
  streams.splice(0).forEach((stream) => stream.stop());
  announcements.stop();
  vi.useRealTimers();
});

describe("intranetStream 연결", () => {
  it("티켓을 받아 그 티켓 주소로 연결하고, 연결되면 open 이 된다", async () => {
    const stream = createStream();
    const statuses: string[] = [];
    stream.subscribe(() => statuses.push(stream.getStatus()));

    stream.start();
    expect(stream.getStatus()).toBe("connecting");
    await flush();
    expect(latest().url).toBe("/api/intranet/stream?ticket=t1");

    latest().open();
    expect(stream.getStatus()).toBe("open");
    expect(statuses).toEqual(["connecting", "open"]);
  });

  it("이미 연결 중이면 start 를 다시 불러도 연결을 하나만 둔다", async () => {
    const stream = await startOpen();
    stream.start();
    await flush();
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(requestTicket).toHaveBeenCalledTimes(1);
  });

  it("첫 연결 때는 전체 재조회 신호를 내지 않는다", async () => {
    await startOpen();
    await advance(5000);
    expect(announcements.seen).toEqual([]);
  });

  it("구독을 해제하면 상태 변화를 더 받지 않는다", async () => {
    const stream = createStream();
    const listener = vi.fn();
    const unsubscribe = stream.subscribe(listener);
    stream.start();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    await flush();
    latest().open();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("intranetStream 신호", () => {
  it("300ms 안에 온 채팅 신호는 방 번호를 합쳐 한 번만 알린다", async () => {
    await startOpen();
    latest().emit("chat", '{"roomId":12,"broadcast":false}');
    latest().emit("chat", '{"roomId":13,"broadcast":false}');
    latest().emit("chat", '{"roomId":12,"broadcast":false}');

    await advance(BATCH_MS - 1);
    expect(announcements.seen).toEqual([]);
    await advance(1);
    expect(announcements.seen).toEqual(["chat:[12,13]"]);
  });

  it("방 번호가 없는 채팅 신호는 빈 목록으로 알린다", async () => {
    await startOpen();
    latest().emit("chat", '{"roomId":null,"broadcast":false}');
    await advance(BATCH_MS);
    expect(announcements.seen).toEqual(["chat:[]"]);
  });

  it("알림 신호는 알림 카드가 듣는 두 창 이벤트를 한 번씩 낸다", async () => {
    await startOpen();
    latest().emit("notifications", '{"broadcast":false}');
    latest().emit("notifications", '{"broadcast":false}');
    await advance(BATCH_MS);
    expect(announcements.seen).toEqual(["notifications", "leave-approvals"]);
  });

  it("broadcast 신호는 0~1초를 더 늦추고, 같은 때 온 개인 신호는 늦추지 않는다", async () => {
    random = 0.5;
    await startOpen();
    latest().emit("chat", '{"roomId":1,"broadcast":true}');
    latest().emit("chat", '{"roomId":7,"broadcast":false}');

    await advance(BATCH_MS);
    expect(announcements.seen).toEqual(["chat:[7]"]);
    await advance(499);
    expect(announcements.seen).toEqual(["chat:[7]"]);
    await advance(1);
    expect(announcements.seen).toEqual(["chat:[7]", "chat:[1]"]);
  });

  it("형식이 잘못된 신호는 무시한다", async () => {
    await startOpen();
    latest().emit("chat", "not-json");
    latest().emit("notifications", "null");
    await advance(2000);
    expect(announcements.seen).toEqual([]);
  });

  it("onChatChanged 로 방 번호 목록을 받는다", async () => {
    announcements.stop();
    const received: number[][] = [];
    const off = onChatChanged((roomIds) => received.push(roomIds));
    await startOpen();
    latest().emit("chat", '{"roomId":5,"broadcast":false}');
    await advance(BATCH_MS);
    off();
    latest().emit("chat", '{"roomId":6,"broadcast":false}');
    await advance(BATCH_MS);
    expect(received).toEqual([[5]]);
  });
});

describe("intranetStream 종료 신호(bye)", () => {
  it("30분 제한(timeout)이면 바로 새 티켓으로 다시 붙고, 붙으면 흩어서 전체를 다시 읽는다", async () => {
    random = 0;
    const stream = await startOpen();
    await advance(MIN_OPEN_FOR_IMMEDIATE_RECONNECT_MS);
    const first = latest();

    first.emit("bye", '{"reason":"timeout"}');
    expect(first.closed).toBe(true);
    await flush();
    expect(FakeEventSource.instances).toHaveLength(2);
    expect(latest().url).toBe("/api/intranet/stream?ticket=t2");

    latest().open();
    expect(stream.getStatus()).toBe("open");
    await advance(BATCH_MS);
    expect(announcements.seen).toEqual(["chat:[]", "notifications", "leave-approvals"]);
  });

  it("재배포(shutdown)로 닫히면 0~2초 흩어서 다시 붙는다", async () => {
    random = 0.5;
    const stream = await startOpen();
    await advance(MIN_OPEN_FOR_IMMEDIATE_RECONNECT_MS);

    latest().emit("bye", '{"reason":"shutdown"}');
    await flush();
    // 재배포는 모든 탭을 같은 순간에 닫는다. 곧바로 붙지 않고 흩어져야 한 순간에 몰리지 않는다
    expect(requestTicket).toHaveBeenCalledTimes(1);
    expect(stream.getStatus()).toBe("connecting");

    await advance(IMMEDIATE_RECONNECT_SPREAD_MS * 0.5 - 1);
    expect(requestTicket).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(requestTicket).toHaveBeenCalledTimes(2);
    expect(FakeEventSource.instances).toHaveLength(2);
  });

  it("재배포(shutdown) 중이라 티켓 요청이 실패하면 오류 간격으로 다시 시도한다", async () => {
    const stream = await startOpen();
    await advance(MIN_OPEN_FOR_IMMEDIATE_RECONNECT_MS);
    requestTicket.mockRejectedValueOnce(new ApiError("Bad Gateway", 502));

    latest().emit("bye", '{"reason":"shutdown"}');
    // random 0.5 이므로 흩어짐은 절반이다. 여기서 받은 티켓 요청이 실패한다
    await advance(IMMEDIATE_RECONNECT_SPREAD_MS * 0.5);
    expect(requestTicket).toHaveBeenCalledTimes(2);
    expect(stream.getStatus()).toBe("connecting");

    await advance(999);
    expect(requestTicket).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(requestTicket).toHaveBeenCalledTimes(3);
    expect(FakeEventSource.instances).toHaveLength(2);
  });

  it("연결된 지 5초가 안 돼 닫히면 바로 붙지 않고 간격을 둔다", async () => {
    await startOpen();
    latest().emit("bye", '{"reason":"shutdown"}');
    await flush();
    expect(requestTicket).toHaveBeenCalledTimes(1);
    await advance(1000);
    expect(requestTicket).toHaveBeenCalledTimes(2);
  });

  it("탭이 너무 많아 닫히면(limit) 다시 붙지 않는다", async () => {
    const stream = await startOpen();
    await advance(MIN_OPEN_FOR_IMMEDIATE_RECONNECT_MS);
    latest().emit("bye", '{"reason":"limit"}');
    await advance(60_000);
    expect(stream.getStatus()).toBe("limited");
    expect(requestTicket).toHaveBeenCalledTimes(1);
  });

  it("계정 잠금·권한 회수(revoked)면 다시 붙지 않는다", async () => {
    const stream = await startOpen();
    latest().emit("bye", '{"reason":"revoked"}');
    await advance(60_000);
    expect(stream.getStatus()).toBe("stopped");
    expect(requestTicket).toHaveBeenCalledTimes(1);
  });

  it("bye 뒤에 오는 연결 오류는 재연결을 한 번 더 일으키지 않는다", async () => {
    await startOpen();
    await advance(MIN_OPEN_FOR_IMMEDIATE_RECONNECT_MS);
    const first = latest();
    first.emit("bye", '{"reason":"timeout"}');
    first.fail();
    await advance(60_000);
    expect(requestTicket).toHaveBeenCalledTimes(2);
    expect(FakeEventSource.instances).toHaveLength(2);
  });
});

describe("intranetStream 근태 신호", () => {
  it("attendance 신호는 묶어서 attendance-changed 창 이벤트로 한 번 알린다", async () => {
    const seen: string[] = [];
    const listener = () => seen.push("attendance");
    window.addEventListener(ATTENDANCE_CHANGED_EVENT, listener);
    try {
      await startOpen();
      latest().emit("attendance", '{"broadcast":false}');
      latest().emit("attendance", '{"broadcast":false}');

      await advance(BATCH_MS - 1);
      expect(seen).toEqual([]);
      await advance(1);
      expect(seen).toEqual(["attendance"]);
    } finally {
      window.removeEventListener(ATTENDANCE_CHANGED_EVENT, listener);
    }
  });
});

describe("intranetStream 유지 신호", () => {
  // 서버가 기본 주기(25초)로 보낸다고 보고, 그 세 배에 여유를 더한 만큼 조용하면 죽은 연결로 본다
  const staleAfter = DEFAULT_ALIVE_EVERY_MS * STALE_AFTER_MISSED_ALIVE + STALE_SLACK_MS;

  it("유지 신호가 오는 동안에는 연결을 그대로 둔다", async () => {
    await startOpen();

    for (let i = 0; i < 5; i++) {
      await advance(DEFAULT_ALIVE_EVERY_MS);
      latest().emit("alive", `{"everyMs":${DEFAULT_ALIVE_EVERY_MS}}`);
    }

    expect(requestTicket).toHaveBeenCalledTimes(1);
    expect(FakeEventSource.instances).toHaveLength(1);
  });

  it("아무것도 오지 않으면 죽은 연결로 보고 흩어서 다시 붙는다", async () => {
    const stream = await startOpen();
    const first = latest();

    await advance(staleAfter - 1);
    expect(requestTicket).toHaveBeenCalledTimes(1);

    await advance(1);
    expect(first.closed).toBe(true);
    expect(stream.getStatus()).toBe("connecting");
    // 재연결은 0~2초 흩어진다 (random 0.5 이므로 1초)
    expect(requestTicket).toHaveBeenCalledTimes(1);
    await advance(IMMEDIATE_RECONNECT_SPREAD_MS * 0.5);
    expect(requestTicket).toHaveBeenCalledTimes(2);
  });

  it("서버가 알려 준 주기를 기준으로 삼는다", async () => {
    await startOpen();
    latest().emit("alive", '{"everyMs":1000}');

    await advance(1000 * STALE_AFTER_MISSED_ALIVE + STALE_SLACK_MS - 1);
    expect(requestTicket).toHaveBeenCalledTimes(1);
    await advance(1 + IMMEDIATE_RECONNECT_SPREAD_MS * 0.5);
    expect(requestTicket).toHaveBeenCalledTimes(2);
  });

  it("채팅 신호도 연결이 살아 있다는 증거로 본다", async () => {
    await startOpen();

    await advance(staleAfter - 1);
    latest().emit("chat", '{"roomId":5,"broadcast":false}');
    await advance(staleAfter - 1);

    expect(requestTicket).toHaveBeenCalledTimes(1);
  });

  it("멈추면 더 이상 다시 붙지 않는다", async () => {
    const stream = await startOpen();

    stream.stop();
    await advance(staleAfter + 60_000);

    expect(requestTicket).toHaveBeenCalledTimes(1);
    expect(stream.getStatus()).toBe("idle");
  });
});

describe("intranetStream 오류 재연결", () => {
  it("오류로 끊기면 1, 2, 4초 간격으로 다시 시도하고, 붙으면 간격을 처음으로 되돌린다", async () => {
    const stream = await startOpen();

    latest().fail();
    expect(latest().closed).toBe(true);
    expect(stream.getStatus()).toBe("connecting");
    await advance(1000);
    expect(FakeEventSource.instances).toHaveLength(2);

    latest().fail();
    await advance(1999);
    expect(FakeEventSource.instances).toHaveLength(2);
    await advance(1);
    expect(FakeEventSource.instances).toHaveLength(3);

    latest().fail();
    await advance(4000);
    expect(FakeEventSource.instances).toHaveLength(4);

    latest().open();
    latest().fail();
    await advance(1000);
    expect(FakeEventSource.instances).toHaveLength(5);
  });

  it("간격에 ±20% 무작위를 더한다", async () => {
    random = 0;
    await startOpen();
    latest().fail();
    await advance(799);
    expect(requestTicket).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(requestTicket).toHaveBeenCalledTimes(2);

    random = 1;
    await flush();
    latest().fail();
    await advance(2399);
    expect(requestTicket).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(requestTicket).toHaveBeenCalledTimes(3);
  });

  it("간격은 30초를 넘지 않는다", async () => {
    await startOpen();
    requestTicket.mockRejectedValue(new ApiError("Service Unavailable", 503));
    latest().fail();
    await advance(1000 + 2000 + 4000 + 8000 + 16000 + 30000);
    expect(requestTicket).toHaveBeenCalledTimes(7);
    await advance(29_999);
    expect(requestTicket).toHaveBeenCalledTimes(7);
    await advance(1);
    expect(requestTicket).toHaveBeenCalledTimes(8);
  });

  it("오류로 다시 붙었을 때도 흩어서 전체를 다시 읽는다", async () => {
    random = 0;
    await startOpen();
    latest().fail();
    await advance(1000);
    latest().open();
    await advance(BATCH_MS);
    expect(announcements.seen).toEqual(["chat:[]", "notifications", "leave-approvals"]);
  });

  it.each([401, 403])("티켓 요청이 %i 이면 멈추고 다시 시도하지 않는다", async (statusCode) => {
    requestTicket.mockRejectedValueOnce(new ApiError("no", statusCode));
    const stream = createStream();
    stream.start();
    await flush();
    await advance(60_000);
    expect(stream.getStatus()).toBe("stopped");
    expect(requestTicket).toHaveBeenCalledTimes(1);
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it("티켓 요청이 네트워크 오류나 500 이면 다시 시도한다", async () => {
    requestTicket.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    requestTicket.mockRejectedValueOnce(new ApiError("error", 500));
    const stream = createStream();
    stream.start();
    await flush();
    await advance(1000);
    await advance(2000);
    expect(requestTicket).toHaveBeenCalledTimes(3);
    expect(latest().url).toBe("/api/intranet/stream?ticket=t1");
    latest().open();
    expect(stream.getStatus()).toBe("open");
  });
});

describe("intranetStream 멈춤과 네트워크 복구", () => {
  it("stop 하면 연결을 닫고, 기다리던 재연결과 신호도 버린다", async () => {
    const stream = await startOpen();
    latest().emit("chat", '{"roomId":3,"broadcast":false}');
    stream.stop();
    expect(latest().closed).toBe(true);
    expect(stream.getStatus()).toBe("idle");
    await advance(60_000);
    expect(announcements.seen).toEqual([]);
    expect(requestTicket).toHaveBeenCalledTimes(1);
  });

  it("재연결을 기다리는 중에 stop 하면 다시 시도하지 않는다", async () => {
    const stream = await startOpen();
    latest().fail();
    stream.stop();
    await advance(60_000);
    expect(requestTicket).toHaveBeenCalledTimes(1);
  });

  it("티켓을 받는 중에 stop 하면 늦게 온 티켓으로 연결하지 않는다", async () => {
    let resolveTicket!: (ticket: string) => void;
    requestTicket.mockImplementationOnce(() => new Promise((resolve) => (resolveTicket = resolve)));
    const stream = createStream();
    stream.start();
    stream.stop();
    resolveTicket("late");
    await flush();
    expect(FakeEventSource.instances).toHaveLength(0);
    expect(stream.getStatus()).toBe("idle");
  });

  it("stop 뒤에 다시 start 하면 첫 연결로 취급한다", async () => {
    const stream = await startOpen();
    stream.stop();
    stream.start();
    await flush();
    latest().open();
    await advance(5000);
    expect(stream.getStatus()).toBe("open");
    expect(announcements.seen).toEqual([]);
  });

  it("멈춘 뒤(stopped)에도 다시 start 할 수 있다", async () => {
    const stream = await startOpen();
    latest().emit("bye", '{"reason":"revoked"}');
    stream.start();
    await flush();
    expect(requestTicket).toHaveBeenCalledTimes(2);
    expect(stream.getStatus()).toBe("connecting");
  });

  it("재연결을 기다리는 중에 네트워크가 돌아오면 바로 시도한다", async () => {
    await startOpen();
    latest().fail();
    window.dispatchEvent(new Event("online"));
    await flush();
    expect(FakeEventSource.instances).toHaveLength(2);
    await advance(60_000);
    expect(FakeEventSource.instances).toHaveLength(2);
  });

  it("연결돼 있을 때 네트워크가 돌아오면 조용히 죽었을 수 있어 새로 연결한다", async () => {
    await startOpen();
    const first = latest();
    window.dispatchEvent(new Event("online"));
    await flush();
    expect(first.closed).toBe(true);
    expect(FakeEventSource.instances).toHaveLength(2);
  });

  it("stop 뒤에는 네트워크 복구 이벤트에 반응하지 않는다", async () => {
    const stream = await startOpen();
    stream.stop();
    window.dispatchEvent(new Event("online"));
    await flush();
    expect(requestTicket).toHaveBeenCalledTimes(1);
  });
});
