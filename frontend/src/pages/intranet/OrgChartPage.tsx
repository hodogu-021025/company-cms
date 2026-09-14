import { useEffect, useState } from "react";
import { ApiError } from "../../api/client";
import { fetchOrganization, type Organization } from "../../api/departments";
import { useAuth } from "../../auth/AuthContext";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { MemberList } from "../../components/intranet/MemberList";
import { panelCardStyle } from "../../styles/shared";

// 조직도: 부서별 구성원(팀장 먼저)과 아직 부서가 없는 직원
export function OrgChartPage() {
  const { user } = useAuth();
  const [org, setOrg] = useState<Organization | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchOrganization()
      .then((o) => {
        if (!cancelled) setOrg(o);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "조직도를 불러오지 못했습니다.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const myUserId = user?.userId ?? null;
  // 경영진(관리자가 속한 부서)은 맨 위에 가로로 넓게, 나머지 부서는 그 아래 격자로. 부서 미배정 직원은 조직도에 그리지 않는다
  const leadership = org?.departments.filter((d) => d.members.some((m) => m.admin)) ?? [];
  const teams = org?.departments.filter((d) => !leadership.includes(d)) ?? [];
  const total = org ? org.departments.reduce((n, d) => n + d.members.length, 0) : 0;

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 48px" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 16 }}>
          <h1 style={{ margin: 0, fontSize: 22, color: "var(--color-text)" }}>조직도</h1>
          {org && <span style={{ fontSize: 13, color: "var(--color-text-muted)" }}>{org.departments.length}개 부서 · {total}명</span>}
        </div>
        {error && <p style={{ margin: "0 0 12px", color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}
        {org === null ? (
          !error && <LogoLoader />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {leadership.map((d) => (
              <section key={d.id} style={{ ...panelCardStyle, display: "flex", flexDirection: "column", gap: 12, borderColor: "var(--color-primary)" }} aria-label={`${d.name} 부서`}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                  <h2 style={{ margin: 0, fontSize: 17, color: "var(--color-text)" }}>{d.name}</h2>
                  <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{d.members.length}명</span>
                </div>
                <MemberList members={d.members} myUserId={myUserId} />
              </section>
            ))}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16, alignItems: "start" }}>
              {teams.map((d) => (
                <section key={d.id} style={{ ...panelCardStyle, display: "flex", flexDirection: "column", gap: 12 }} aria-label={`${d.name} 부서`}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                    <h2 style={{ margin: 0, fontSize: 16, color: "var(--color-text)" }}>{d.name}</h2>
                    <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{d.members.length}명</span>
                  </div>
                  <MemberList members={d.members} myUserId={myUserId} compact />
                </section>
              ))}
            </div>
            {org.departments.length === 0 && <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: 14 }}>아직 부서가 없습니다.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
