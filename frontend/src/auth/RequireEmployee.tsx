import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { isEmployee } from "../api/types";
import { LogoLoader } from "../components/LogoLoader";
import { AccessDeniedPage } from "../pages/AccessDeniedPage";
import { useAuth } from "./AuthContext";

// 인트라넷 화면 가드: 로그인 안 했으면 로그인으로, 직원·관리자가 아니면 안내만 보여준다.
export function RequireEmployee({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LogoLoader label="로그인 확인 중" />;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (!isEmployee(user)) {
    return <AccessDeniedPage message="직원만 접근할 수 있습니다." />;
  }
  return <>{children}</>;
}
