import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../theme/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme: () => {} }) }));
const auth = vi.hoisted(() => ({ user: null as null | { userId: number; username: string; roles: string[] } }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));

import { RequireAdmin } from "../auth/RequireAdmin";
import { RequireEmployee } from "../auth/RequireEmployee";

function renderAt(path: string, element: React.ReactNode) {
  return render(
    <MemoryRouter initialEntries={["/somewhere", path]}>
      <Routes>
        <Route path="/somewhere" element={<p>이전 화면</p>} />
        <Route path="*" element={element} />
      </Routes>
    </MemoryRouter>,
  );
}

// 권한이 없는 화면은 404 와 같은 안내 화면이다: 로고, 제목, 이유, 이전 페이지·홈 버튼
describe("AccessDeniedPage (권한 가드)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("회원이 인트라넷에 들어오면 직원만 접근할 수 있다고 알리고 공개 홈으로 안내한다", async () => {
    auth.user = { userId: 1, username: "member", roles: ["ROLE_MEMBER"] };
    renderAt("/intranet/attendance", <RequireEmployee><p>근태 화면</p></RequireEmployee>);
    expect(screen.getByRole("img", { name: "STAR" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "접근 권한이 없습니다" })).toBeInTheDocument();
    expect(screen.getByText("직원만 접근할 수 있습니다.")).toBeInTheDocument();
    expect(screen.queryByText("근태 화면")).toBeNull();
    // 인트라넷에 들어올 수 없는 회원이라 공개 홈으로
    expect(screen.getByRole("link", { name: "홈으로" })).toHaveAttribute("href", "/");
    await userEvent.click(screen.getByRole("button", { name: "이전 페이지" }));
    expect(await screen.findByText("이전 화면")).toBeInTheDocument();
  });

  it("직원이 관리자 화면에 들어오면 관리자만 접근할 수 있다고 알리고 인트라넷 홈으로 안내한다", () => {
    auth.user = { userId: 2, username: "staff", roles: ["ROLE_EMPLOYEE"] };
    renderAt("/intranet/admin/users", <RequireAdmin><p>계정 관리</p></RequireAdmin>);
    expect(screen.getByText("관리자만 접근할 수 있습니다.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "인트라넷 홈으로" })).toHaveAttribute("href", "/intranet");
  });

  it("권한이 있으면 화면을 그대로 보여준다", () => {
    auth.user = { userId: 3, username: "admin", roles: ["ROLE_ADMIN"] };
    renderAt("/intranet/admin/users", <RequireAdmin><p>계정 관리</p></RequireAdmin>);
    expect(screen.getByText("계정 관리")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "접근 권한이 없습니다" })).toBeNull();
  });
});
