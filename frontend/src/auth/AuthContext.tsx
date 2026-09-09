import { createContext, useContext } from "react";
import type { CurrentUser } from "../api/types";

export interface AuthContextValue {
  user: CurrentUser | null;
  loading: boolean;
  login: (username: string, password: string, autoLogin?: boolean) => Promise<void>;
  logout: () => Promise<void>;
  // 구독 상태처럼 로그인은 유지된 채 서버 쪽 사용자 정보만 바뀌었을 때 다시 불러온다.
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth는 AuthProvider 내부에서만 사용할 수 있습니다.");
  }
  return ctx;
}
