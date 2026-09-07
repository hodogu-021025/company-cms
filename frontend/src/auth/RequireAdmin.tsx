import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { isAdmin } from "../api/types";
import { useAuth } from "./AuthContext";

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <p style={{ margin: 40 }}>확인 중...</p>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!isAdmin(user)) {
    return <p style={{ margin: 40 }}>관리자만 접근할 수 있습니다.</p>;
  }
  return <>{children}</>;
}
