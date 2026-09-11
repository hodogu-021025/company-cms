import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] } as { userId: number; username: string; roles: string[] } | null }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));

import { IntranetChatButton } from "./IntranetChatButton";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <IntranetChatButton />
    </MemoryRouter>,
  );
}

// jsdom 에는 포인터 캡처 API 가 없다
beforeEach(() => {
  auth.user = { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] };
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

    // 짧게 누르기 = 클릭 → 패널 토글
    fireEvent.pointerDown(button, { button: 0, pointerId: 1, clientY: 100 });
    fireEvent.pointerUp(button, { pointerId: 1, clientY: 101 });
    fireEvent.click(button);
    expect(screen.getByRole("region", { name: "사내 채팅" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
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

  it("화면 밖으로는 나가지 않고, 저장된 높이로 다시 나타난다", () => {
    localStorage.setItem("intranetChatButtonTop", "300");
    renderAt("/intranet");
    const button = screen.getByRole("button", { name: "사내 채팅 열기" });
    expect(button.style.top).toBe("300px");

    // 위로 한참 끌어도 8px 아래로 내려오지 않는다
    fireEvent.pointerDown(button, { button: 0, pointerId: 3, clientY: 300 });
    fireEvent.pointerMove(button, { pointerId: 3, clientY: -500 });
    expect(button.style.top).toBe("8px");
    fireEvent.pointerUp(button, { pointerId: 3, clientY: -500 });
  });
});
