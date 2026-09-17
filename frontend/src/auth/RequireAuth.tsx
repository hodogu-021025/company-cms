import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { LogoLoader } from "../components/LogoLoader";
import { useAuth } from "./AuthContext";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  // 로그인 세션을 되살리는 동안. 다른 화면과 같은 로고 로딩 표시를 쓴다
  if (loading) {
    return <LogoLoader label="로그인 확인 중" />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}
