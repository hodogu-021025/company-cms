import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { apiJson, setAccessToken } from "../api/client";
import type { CurrentUser } from "../api/types";

interface AuthContextValue {
  user: CurrentUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  // 구독 상태처럼 로그인은 유지된 채 서버 쪽 사용자 정보만 바뀌었을 때 다시 불러온다.
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchCurrentUser(): Promise<CurrentUser> {
  return apiJson<CurrentUser>("/users/me");
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 새로고침 후에도 refreshToken 쿠키로 로그인 상태를 복원한다.
    // 쿠키가 없거나 만료됐으면 401이 나는데, 이건 "로그인 안 한 상태"일 뿐이라 정상 흐름이다.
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

  async function login(username: string, password: string) {
    const { accessToken } = await apiJson<{ accessToken: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    setAccessToken(accessToken);
    setUser(await fetchCurrentUser());
  }

  async function logout() {
    try {
      await apiJson<void>("/auth/logout", { method: "POST" });
    } finally {
      // 쿠키 삭제 요청이 실패해도 최소한 이 브라우저 탭에서는 로그아웃된 것처럼 동작하도록 한다.
      setAccessToken(null);
      setUser(null);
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
