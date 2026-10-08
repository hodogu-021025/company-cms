import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { isAdmin } from "../api/types";
import { LogoLoader } from "../components/LogoLoader";
import { AccessDeniedPage } from "../pages/AccessDeniedPage";
import { useAuth } from "./AuthContext";

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LogoLoader label="로그인 확인 중" />;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (!isAdmin(user)) {
    return <AccessDeniedPage message="관리자만 접근할 수 있습니다." />;
  }
  return <>{children}</>;
}
