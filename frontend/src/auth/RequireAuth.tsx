import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { LogoLoader } from "../components/LogoLoader";
import { useAuth } from "./AuthContext";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  // 로그인 세션을 되살리는 동안. 다른 화면과 같은 로고 로딩 표시를 쓴다
  if (loading) {
    return <LogoLoader label="로그인 확인 중" />;
  }
  if (!user) {
    // 로그인 뒤 이 화면(예: 채용 지원 페이지)으로 돌아올 수 있게 가려던 주소를 넘긴다
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <>{children}</>;
}
