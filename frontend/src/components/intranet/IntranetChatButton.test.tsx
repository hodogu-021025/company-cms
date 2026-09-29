import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] } as { userId: number; username: string; roles: string[] } | null }));
vi.mock("../../theme/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme: () => {} }) }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));

vi.mock("../LogoLoader", () => ({ LogoLoader: () => null }));

const sound = vi.hoisted(() => ({ play: vi.fn() }));
vi.mock("./chatAlertSound", () => ({ chatAlertSound: sound }));

// 채팅 API 는 여기서 검사하지 않는다 (패널은 IntranetChatPanel.test 에서). 방 목록 미리 받기가 hover 에서 나가는지만 본다
const api = vi.hoisted(() => ({ fetchUnreadCounts: vi.fn(), fetchRooms: vi.fn() }));
vi.mock("../../api/messenger", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/messenger")>();
  return { ...actual, ...api };
});

// 실제 연결은 티켓 요청과 EventSource 가 필요하다. 기본은 끊김(idle)이라 기존 폴링 검사가 그대로 돈다
vi.mock("../../lib/intranetStream", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/intranetStream")>();
  const { fakeStream } = await import("../../test/fakeIntranetStream");
  return { ...actual, intranetStream: fakeStream };
});

import { CHAT_CHANGED_EVENT } from "../../lib/intranetStream";
import { fakeStream, resetFakeStream, setFakeStreamStatus } from "../../test/fakeIntranetStream";
import { IntranetChatButton } from "./IntranetChatButton";
import { resetChatCaches } from "./chatCache";

function emitChatChanged(roomIds: number[]) {
  window.dispatchEvent(new CustomEvent(CHAT_CHANGED_EVENT, { detail: { roomIds } }));
}

// 실제 헤더 대신 높이 72px 짜리 <header> 를 두어 상한 계산을 검사한다 (jsdom 은 레이아웃이 없어 직접 흉내낸다)
function renderAt(path: string) {
  const result = render(
    <MemoryRouter initialEntries={[path]}>
      <header data-testid="fake-header" />
      <IntranetChatButton />
    </MemoryRouter>,
  );
  const header = result.container.querySelector("header")!;
  header.getBoundingClientRect = () => ({ height: 72, top: 0, bottom: 72, left: 0, right: 0, width: 0, x: 0, y: 0, toJSON: () => ({}) });
  return result;
}

// jsdom 에는 포인터 캡처 API 가 없다
beforeEach(() => {
  auth.user = { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] };
  api.fetchUnreadCounts.mockResolvedValue({ messages: 0});
  api.fetchRooms.mockResolvedValue([]);
  resetChatCaches();
  resetFakeStream();
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => true);
});

describe("IntranetChatButton", () => {
  it("인트라넷이 아니거나 직원이 아니면 보이지 않는다", () => {
    renderAt("/");
    expect(screen.queryByRole("button", { name: "사내 채팅 열기" })).toBeNull();
    auth.user = { userId: 2, username: "member", roles: ["ROLE_MEMBER"] };
    renderAt("/intranet");
    expect(screen.queryByRole("button", { name: "사내 채팅 열기" })).toBeNull();
  });

  it("좁은 창(1240px 미만)에서는 옮긴 적이 없으면 오른쪽 아래에 두어 페이지 우측 상단을 가리지 않는다", () => {
    window.innerWidth = 830;
    window.innerHeight = 900;
    renderAt("/intranet");
    const button = screen.getByRole("button", { name: "사내 채팅 열기" });
    // 900 - 버튼 60 - 여백 8
    expect(button.style.top).toBe("832px");
    // 창이 넓어지면 기본 자리(헤더 아래)로 돌아간다
    window.innerWidth = 1400;
    fireEvent(window, new Event("resize"));
    expect(button.style.top).toBe("84px");
  });

  it("클릭하면 안내 패널이 열리고, 위아래로 끌면 버튼이 따라오며 위치가 저장된다", () => {
    window.innerWidth = 1400;
    renderAt("/intranet");
    const button = screen.getByRole("button", { name: "사내 채팅 열기" });
    expect(button.style.top).toBe("84px");
    expect(button.style.right).toBe("20px");

    // 마우스를 올리면 방 목록을 미리 받아 둔다
    fireEvent.mouseEnter(button);
    expect(api.fetchRooms).toHaveBeenCalledTimes(1);

    // 짧게 누르기 = 클릭 → 패널 토글
    fireEvent.pointerDown(button, { button: 0, pointerId: 1, clientY: 100 });
    fireEvent.pointerUp(button, { pointerId: 1, clientY: 101 });
    fireEvent.click(button);
    expect(screen.getByRole("region", { name: "사내 채팅" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "사내 채팅 닫기" }));
    expect(screen.queryByRole("region", { name: "사내 채팅" })).toBeNull();

    // 아래로 200px 끌기 → top 이 284 로, 패널은 열리지 않고, 저장된다
    fireEvent.pointerDown(button, { button: 0, pointerId: 2, clientY: 100 });
    fireEvent.pointerMove(button, { pointerId: 2, clientY: 300 });
    expect(button.style.top).toBe("284px");
    fireEvent.pointerUp(button, { pointerId: 2, clientY: 300 });
    fireEvent.click(button);
    expect(screen.queryByRole("region", { name: "사내 채팅" })).toBeNull();
    expect(localStorage.getItem("intranetChatButtonTop")).toBe("284");
    // 가로 방향 이동은 무시된다(오른쪽 고정)
    expect(button.style.right).toBe("20px");
  });

  it("안 읽은 메시지는 오른쪽 위 파란 숫자로 보인다", async () => {
    api.fetchUnreadCounts.mockResolvedValue({ messages: 2 });
    renderAt("/intranet");
    const messages = await screen.findByLabelText("안 읽은 메시지 2건");
    expect(messages.style.right).toBe("-2px");
    expect((messages.firstElementChild as HTMLElement).style.backgroundColor).toBe("var(--color-primary)");
    expect(screen.getByRole("button", { name: "사내 채팅 열기 (안 읽은 메시지 2건)" })).toBeInTheDocument();
  });

  it("헤더 안으로는 들어가지 않고, 저장된 높이로 다시 나타난다", () => {
    window.innerWidth = 1400;
    localStorage.setItem("intranetChatButtonTop", "300");
    renderAt("/intranet");
    const button = screen.getByRole("button", { name: "사내 채팅 열기" });
    expect(button.style.top).toBe("300px");

    // 위로 한참 끌어도 헤더(72px) 아래 8px 에서 멈춘다
    fireEvent.pointerDown(button, { button: 0, pointerId: 3, clientY: 300 });
    fireEvent.pointerMove(button, { pointerId: 3, clientY: -500 });
    expect(button.style.top).toBe("80px");
    fireEvent.pointerUp(button, { pointerId: 3, clientY: -500 });
    expect(localStorage.getItem("intranetChatButtonTop")).toBe("80");
  });
});

describe("IntranetChatButton 알림음", () => {
  it("안 읽은 메시지가 늘어날 때만 울리고, 첫 값이나 줄어들 때는 울리지 않는다", async () => {
    vi.useFakeTimers();
    try {
      api.fetchUnreadCounts.mockResolvedValue({ messages: 1});
      renderAt("/intranet");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(screen.getByLabelText("안 읽은 메시지 1건")).toBeInTheDocument();
      expect(sound.play).not.toHaveBeenCalled(); // 페이지를 막 열었을 때의 값은 기준일 뿐

      api.fetchUnreadCounts.mockResolvedValue({ messages: 2});
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
      expect(sound.play).toHaveBeenCalledTimes(1); // 메시지가 하나 더 왔다

      api.fetchUnreadCounts.mockResolvedValue({ messages: 0});
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
      expect(sound.play).toHaveBeenCalledTimes(1); // 읽어서 줄어든 건 알림이 아니다

      api.fetchUnreadCounts.mockResolvedValue({ messages: 1 });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
      expect(sound.play).toHaveBeenCalledTimes(2); // 다시 새 메시지
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("IntranetChatButton 실시간 연결", () => {
  let visibility: ReturnType<typeof vi.spyOn> | null = null;
  beforeEach(() => {
    api.fetchUnreadCounts.mockClear();
    sound.play.mockClear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    visibility?.mockRestore();
    visibility = null;
    vi.useRealTimers();
    resetFakeStream();
  });

  const tick = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });

  it("인트라넷 화면의 직원에게만 연결을 열고, 화면에서 사라지면 닫는다", () => {
    const outside = renderAt("/");
    expect(fakeStream.start).not.toHaveBeenCalled();
    outside.unmount();

    auth.user = { userId: 2, username: "member", roles: ["ROLE_MEMBER"] };
    const member = renderAt("/intranet");
    expect(fakeStream.start).not.toHaveBeenCalled();
    member.unmount();

    auth.user = { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] };
    const view = renderAt("/intranet");
    expect(fakeStream.start).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(fakeStream.stop).toHaveBeenCalledTimes(1);
  });

  it("연결이 붙으면 그 순간 다시 읽지 않고, 배지를 10분 간격으로만 읽는다", async () => {
    renderAt("/intranet");
    await tick(0);
    expect(api.fetchUnreadCounts).toHaveBeenCalledTimes(1);

    await act(async () => setFakeStreamStatus("open"));
    await tick(4000);
    expect(api.fetchUnreadCounts).toHaveBeenCalledTimes(1);
    await tick(596_000);
    expect(api.fetchUnreadCounts).toHaveBeenCalledTimes(2);

    // 끊기면 원래 간격(4초)으로 돌아간다
    await act(async () => setFakeStreamStatus("connecting"));
    await tick(4000);
    expect(api.fetchUnreadCounts).toHaveBeenCalledTimes(3);
  });

  it("채팅 신호가 오면 숨긴 탭에서도 바로 배지를 읽고, 늘었으면 알림음을 낸다", async () => {
    api.fetchUnreadCounts.mockResolvedValue({ messages: 1});
    await act(async () => setFakeStreamStatus("open"));
    renderAt("/intranet");
    await tick(0);
    expect(sound.play).not.toHaveBeenCalled();

    visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    api.fetchUnreadCounts.mockResolvedValue({ messages: 2});
    await act(async () => {
      emitChatChanged([5]);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(api.fetchUnreadCounts).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText("안 읽은 메시지 2건")).toBeInTheDocument();
    expect(sound.play).toHaveBeenCalledTimes(1);
  });

  it("패널이 열려 있고 탭이 보이면 배지를 직접 읽지 않고, 숨긴 탭이면 읽어 알림음을 낸다", async () => {
    api.fetchUnreadCounts.mockResolvedValue({ messages: 1});
    renderAt("/intranet");
    await tick(0);
    const button = screen.getByRole("button", { name: /사내 채팅 열기/ });
    fireEvent.pointerDown(button, { button: 0, pointerId: 1, clientY: 100 });
    fireEvent.pointerUp(button, { pointerId: 1, clientY: 100 });
    fireEvent.click(button);
    await tick(0);
    expect(api.fetchUnreadCounts).toHaveBeenCalledTimes(1);

    visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    await act(async () => {
      emitChatChanged([5]);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(api.fetchUnreadCounts).toHaveBeenCalledTimes(1);

    visibility.mockReturnValue("hidden");
    api.fetchUnreadCounts.mockResolvedValue({ messages: 3});
    await act(async () => {
      emitChatChanged([5]);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(api.fetchUnreadCounts).toHaveBeenCalledTimes(2);
    expect(sound.play).toHaveBeenCalledTimes(1);
  });
});
