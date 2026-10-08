import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: null as null | { userId: number }, login: vi.fn() }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false, login: auth.login }) }));
vi.mock("../theme/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme: () => {} }) }));
vi.mock("../components/Header", () => ({ Header: () => null }));

import { RequireAuth } from "../auth/RequireAuth";
import { LoginPage } from "./LoginPage";

function Where() {
  const location = useLocation();
  return <p>지금 위치 {location.pathname + location.search}</p>;
}

// 로그인이 필요한 화면(채용 지원 페이지 등)에 로그인 없이 들어오면 로그인으로 보내고, 로그인하면 그 화면으로 돌아간다
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<Where />} />
        <Route
          path="/careers/:group/:id/apply"
          element={
            <RequireAuth>
              <Where />
            </RequireAuth>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

async function fillAndLogin() {
  await userEvent.type(screen.getByLabelText("아이디"), "user1");
  await userEvent.type(screen.getByLabelText("비밀번호"), "pw");
  await userEvent.click(screen.getByRole("button", { name: "로그인" }));
}

describe("LoginPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = null;
    // 로그인이 되면 이후 렌더에서 사용자가 있는 것으로 본다
    auth.login.mockImplementation(async () => {
      auth.user = { userId: 1 };
    });
  });

  it("로그인이 필요한 화면에서 보내졌으면 로그인 뒤 그 화면으로 돌아간다", async () => {
    renderAt("/careers/develop/backend-engineer/apply?x=1");
    expect(screen.getByRole("heading", { name: "로그인" })).toBeInTheDocument();
    await fillAndLogin();
    expect(auth.login).toHaveBeenCalledWith("user1", "pw", false);
    expect(await screen.findByText("지금 위치 /careers/develop/backend-engineer/apply?x=1")).toBeInTheDocument();
  });

  it("바로 로그인 화면으로 왔으면 홈으로 간다", async () => {
    renderAt("/login");
    await fillAndLogin();
    expect(await screen.findByText("지금 위치 /")).toBeInTheDocument();
  });

  it("이미 로그인한 상태로 들어오면 폼 없이 홈으로 보낸다", () => {
    auth.user = { userId: 1 };
    renderAt("/login");
    expect(screen.queryByRole("heading", { name: "로그인" })).not.toBeInTheDocument();
    expect(screen.getByText("지금 위치 /")).toBeInTheDocument();
  });
});
