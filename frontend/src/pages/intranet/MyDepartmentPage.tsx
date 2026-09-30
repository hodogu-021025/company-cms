import { useEffect, useState } from "react";
import { ApiError } from "../../api/client";
import { fetchMyDepartment, type DepartmentGroup } from "../../api/departments";
import { useAuth } from "../../auth/AuthContext";
import { Header } from "../../components/Header";
import { ErrorRetry } from "../../components/ErrorRetry";
import { LogoLoader } from "../../components/LogoLoader";
import { MemberList } from "../../components/intranet/MemberList";
import { panelCardStyle } from "../../styles/shared";

// 내 부서: 부서 이름과 구성원. 부서가 아직 없으면 안내만
export function MyDepartmentPage() {
  const { user } = useAuth();
  // undefined = 아직 안 읽음, null = 부서 없음
  const [group, setGroup] = useState<DepartmentGroup | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  // "다시 시도"를 누르면 올려 다시 읽는다
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchMyDepartment()
      .then((g) => {
        if (!cancelled) setGroup(g);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "부서 정보를 불러오지 못했습니다.");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  function retry() {
    setError(null);
    setGroup(undefined);
    setAttempt((n) => n + 1);
  }

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 48px" }}>
        <h1 style={{ margin: "0 0 16px", fontSize: 22, color: "var(--color-text)" }}>내 부서</h1>
        {error && <ErrorRetry message={error} onRetry={retry} />}
        {group === undefined ? (
          !error && <LogoLoader />
        ) : group === null ? (
          <div style={{ ...panelCardStyle, textAlign: "center", color: "var(--color-text-muted)", fontSize: 14, lineHeight: 1.7 }}>
            아직 배정된 부서가 없습니다.
            <br />
            관리자가 부서 관리에서 부서를 배정하면 여기에 보입니다.
          </div>
        ) : (
          <div style={{ ...panelCardStyle, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 18, color: "var(--color-text)" }}>{group.name}</h2>
              <span style={{ fontSize: 13, color: "var(--color-text-muted)" }}>{group.members.length}명</span>
            </div>
            <MemberList members={group.members} myUserId={user?.userId ?? null} />
          </div>
        )}
      </div>
    </div>
  );
}
