import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { apiJson, setAccessToken } from "../api/client";
import type { CurrentUser } from "../api/types";

interface AuthContextValue {
  user: CurrentUser | null;
  loading: boolean;
  login: (username: string, password: string, autoLogin?: boolean) => Promise<void>;
  logout: () => Promise<void>;
  // 구독 상태처럼 로그인은 유지된 채 서버 쪽 사용자 정보만 바뀌었을 때 다시 불러온다.
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// "자동 로그인" 체크 여부를 기억해두는 localStorage 키. refreshToken 쿠키 자체는 체크 여부와
// 무관하게 항상 7일짜리로 내려오므로(백엔드 변경 없이), 브라우저를 아예 새로 열었을 때
// 그 쿠키로 자동 로그인을 시도할지 말지는 프론트에서 이 값으로 판단한다.
const AUTO_LOGIN_KEY = "autoLogin";
// 체크 안 한 상태로 로그인한 "이 탭"에서는 새로고침해도 로그인이 풀리면 안 되니,
// 탭이 닫히면 사라지는 sessionStorage에 "이번 세션에서는 로그인 시도를 해도 된다"는 표시를 남긴다.
const SESSION_AUTHED_KEY = "sessionAuthed";

async function fetchCurrentUser(): Promise<CurrentUser> {
  return apiJson<CurrentUser>("/users/me");
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 새로고침 후에도 refreshToken 쿠키로 로그인 상태를 복원한다.
    // 쿠키가 없거나 만료됐으면 401이 나는데, 이건 "로그인 안 한 상태"일 뿐이라 정상 흐름이다.
    // "자동 로그인"을 체크하지 않고 로그인했었다면, 같은 탭 안에서의 새로고침(sessionStorage가
    // 살아있음)까지만 로그인을 유지하고, 브라우저를 완전히 새로 열었을 때는 refresh를 시도하지 않는다.
    const autoLogin = localStorage.getItem(AUTO_LOGIN_KEY) === "true";
    const sessionAuthed = sessionStorage.getItem(SESSION_AUTHED_KEY) === "true";
    if (!autoLogin && !sessionAuthed) {
      setLoading(false);
      return;
    }

    (async () => {
      try {
        const { accessToken } = await apiJson<{ accessToken: string }>("/auth/refresh", {
          method: "POST",
        });
        setAccessToken(accessToken);
        setUser(await fetchCurrentUser());
      } catch {
        setAccessToken(null);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function login(username: string, password: string, autoLogin = false) {
    const { accessToken } = await apiJson<{ accessToken: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    setAccessToken(accessToken);
    setUser(await fetchCurrentUser());

    localStorage.setItem(AUTO_LOGIN_KEY, String(autoLogin));
    sessionStorage.setItem(SESSION_AUTHED_KEY, "true");
  }

  async function logout() {
    try {
      await apiJson<void>("/auth/logout", { method: "POST" });
    } finally {
      // 쿠키 삭제 요청이 실패해도 최소한 이 브라우저 탭에서는 로그아웃된 것처럼 동작하도록 한다.
      setAccessToken(null);
      setUser(null);
      localStorage.removeItem(AUTO_LOGIN_KEY);
      sessionStorage.removeItem(SESSION_AUTHED_KEY);
    }
  }

  async function refreshUser() {
    setUser(await fetchCurrentUser());
  }

  return <AuthContext.Provider value={{ user, loading, login, logout, refreshUser }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth는 AuthProvider 내부에서만 사용할 수 있습니다.");
  }
  return ctx;
}
