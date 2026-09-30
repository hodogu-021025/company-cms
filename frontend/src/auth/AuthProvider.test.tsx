import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiJson, setAccessToken } from "../api/client";
import type { CurrentUser } from "../api/types";
import { useAuth } from "./AuthContext";
import { AuthProvider } from "./AuthProvider";

// 요청 도중 세션이 끝났다는 알림을 테스트에서 직접 보낼 수 있게 받아 둔다
const sessionExpired = vi.hoisted(() => ({ listener: null as null | (() => void) }));
vi.mock("../api/client", () => ({
  apiJson: vi.fn(),
  setAccessToken: vi.fn(),
  onSessionExpired: vi.fn((listener: () => void) => {
    sessionExpired.listener = listener;
    return () => {};
  }),
}));

const apiJsonMock = vi.mocked(apiJson);
const setAccessTokenMock = vi.mocked(setAccessToken);

const ME: CurrentUser = {
  userId: 1,
  username: "tester",
  fullName: "테스터",
  email: "tester@example.com",
  phoneNumber: null,
  roles: ["ROLE_MEMBER"],
  plan: "FREE",
  billingCycle: "MONTHLY",
  subscribed: false,
};

function Probe() {
  const { user, loading, login, logout } = useAuth();
  return (
    <div>
      <output data-testid="state">{loading ? "loading" : user ? `user:${user.username}` : "anon"}</output>
      <button type="button" onClick={() => login("tester", "pw", true)}>
        login-remember
      </button>
      <button type="button" onClick={() => logout()}>
        logout
      </button>
    </div>
  );
}

function renderProvider() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
}

function mockApi(routes: Record<string, unknown>) {
  apiJsonMock.mockImplementation(async (path: string) => {
    if (!(path in routes)) throw new Error(`unexpected call: ${path}`);
    const value = routes[path];
    if (value instanceof Error) throw value;
    return value;
  });
}

beforeEach(() => {
  apiJsonMock.mockReset();
  setAccessTokenMock.mockReset();
});

describe("AuthProvider 세션 복원", () => {
  it("자동 로그인도, 이 세션의 로그인 기록도 없으면 refresh를 시도하지 않는다", async () => {
    renderProvider();

    expect(screen.getByTestId("state")).toHaveTextContent("anon");
    await waitFor(() => expect(apiJsonMock).not.toHaveBeenCalled());
  });

  it("자동 로그인이 켜져 있으면 브라우저를 새로 열어도 refresh로 로그인을 복원한다", async () => {
    localStorage.setItem("autoLogin", "true");
    mockApi({ "/auth/refresh": { accessToken: "restored", user: ME } });

    renderProvider();

    expect(screen.getByTestId("state")).toHaveTextContent("loading");
    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("user:tester"));
    expect(setAccessTokenMock).toHaveBeenCalledWith("restored");
  });

  it("자동 로그인이 꺼져 있어도 같은 탭 새로고침(sessionStorage 유지)에서는 복원한다", async () => {
    sessionStorage.setItem("sessionAuthed", "true");
    mockApi({ "/auth/refresh": { accessToken: "restored", user: ME } });

    renderProvider();

    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("user:tester"));
  });

  it("refresh가 실패하면(쿠키 만료 등) 비로그인 상태로 끝낸다", async () => {
    localStorage.setItem("autoLogin", "true");
    mockApi({ "/auth/refresh": new Error("401") });

    renderProvider();

    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("anon"));
    expect(setAccessTokenMock).toHaveBeenCalledWith(null);
  });
});

describe("AuthProvider login/logout", () => {
  it("자동 로그인을 체크하고 로그인하면 localStorage에 기억하고, 로그아웃하면 지운다", async () => {
    mockApi({ "/auth/login": { accessToken: "issued", user: ME }, "/auth/logout": undefined });
    const user = userEvent.setup();
    renderProvider();

    await user.click(screen.getByRole("button", { name: "login-remember" }));

    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("user:tester"));
    expect(localStorage.getItem("autoLogin")).toBe("true");
    expect(sessionStorage.getItem("sessionAuthed")).toBe("true");
    // 자동 로그인 여부를 서버에도 보낸다 (끄면 로그인 유지 쿠키가 세션 쿠키로 온다)
    expect(apiJsonMock).toHaveBeenCalledWith("/auth/login", expect.objectContaining({ body: expect.stringContaining('"rememberMe":true') }));

    await user.click(screen.getByRole("button", { name: "logout" }));

    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("anon"));
    expect(localStorage.getItem("autoLogin")).toBeNull();
    expect(sessionStorage.getItem("sessionAuthed")).toBeNull();
    expect(setAccessTokenMock).toHaveBeenLastCalledWith(null);
  });

  it("요청 도중 로그인 세션이 끝나면(재발급 실패) 화면의 로그인 상태도 푼다", async () => {
    mockApi({ "/auth/login": { accessToken: "issued", user: ME } });
    const user = userEvent.setup();
    renderProvider();
    await user.click(screen.getByRole("button", { name: "login-remember" }));
    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("user:tester"));

    act(() => sessionExpired.listener?.());
    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("anon"));
    expect(localStorage.getItem("autoLogin")).toBeNull();
  });
});
