import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

import { IntranetChatButton } from "./IntranetChatButton";
import { resetChatCaches } from "./chatCache";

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
  api.fetchUnreadCounts.mockResolvedValue({ messages: 0, notices: 0 });
  api.fetchRooms.mockResolvedValue([]);
  resetChatCaches();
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

  it("클릭하면 안내 패널이 열리고, 위아래로 끌면 버튼이 따라오며 위치가 저장된다", () => {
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

  it("공지 알림은 왼쪽 위 빨간 숫자, 일반 메시지는 오른쪽 위 파란 숫자로 보인다", async () => {
    api.fetchUnreadCounts.mockResolvedValue({ messages: 2, notices: 1 });
    renderAt("/intranet");
    const notices = await screen.findByLabelText("안 읽은 공지 1건");
    const messages = screen.getByLabelText("안 읽은 메시지 2건");
    expect(notices.style.left).toBe("-2px");
    expect(messages.style.right).toBe("-2px");
    expect((notices.firstElementChild as HTMLElement).style.backgroundColor).toBe("var(--color-danger)");
    expect((messages.firstElementChild as HTMLElement).style.backgroundColor).toBe("var(--color-primary)");
    expect(screen.getByRole("button", { name: "사내 채팅 열기 (안 읽은 공지 1건, 안 읽은 메시지 2건)" })).toBeInTheDocument();
  });

  it("헤더 안으로는 들어가지 않고, 저장된 높이로 다시 나타난다", () => {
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
  it("안 읽은 공지·메시지가 늘어날 때만 울리고, 첫 값이나 줄어들 때는 울리지 않는다", async () => {
    vi.useFakeTimers();
    try {
      api.fetchUnreadCounts.mockResolvedValue({ messages: 1, notices: 0 });
      renderAt("/intranet");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(screen.getByLabelText("안 읽은 메시지 1건")).toBeInTheDocument();
      expect(sound.play).not.toHaveBeenCalled(); // 페이지를 막 열었을 때의 값은 기준일 뿐

      api.fetchUnreadCounts.mockResolvedValue({ messages: 2, notices: 0 });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
      expect(sound.play).toHaveBeenCalledTimes(1); // 메시지가 하나 더 왔다

      api.fetchUnreadCounts.mockResolvedValue({ messages: 0, notices: 0 });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
      expect(sound.play).toHaveBeenCalledTimes(1); // 읽어서 줄어든 건 알림이 아니다

      api.fetchUnreadCounts.mockResolvedValue({ messages: 0, notices: 1 });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
      expect(sound.play).toHaveBeenCalledTimes(2); // 새 공지
    } finally {
      vi.useRealTimers();
    }
  });
});
