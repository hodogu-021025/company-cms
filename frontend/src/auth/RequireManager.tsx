import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { isAdmin, isManager } from "../api/types";
import { LogoLoader } from "../components/LogoLoader";
import { AccessDeniedPage } from "../pages/AccessDeniedPage";
import { useAuth } from "./AuthContext";

// 채용 관리·문제 관리 가드: 팀장(ROLE_MANAGER)과 관리자만. 로그인 안 했으면 로그인으로 보낸다.
// 팀장이 실제로 볼 수 있는 직군은 서버가 부서로 정한다 (CareerGroupDepartments)
export function RequireManager({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LogoLoader label="로그인 확인 중" />;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (!isManager(user) && !isAdmin(user)) {
    return <AccessDeniedPage message="팀장과 관리자만 접근할 수 있습니다." />;
  }
  return <>{children}</>;
}
