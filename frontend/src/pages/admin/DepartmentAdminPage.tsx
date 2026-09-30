import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { apiJson, ApiError } from "../../api/client";
import { assignDepartment, createDepartment, deleteDepartment, fetchAdminOrganization, renameDepartment, type Organization } from "../../api/departments";
import type { UserSummary } from "../../api/types";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { SelectMenu } from "../../components/SelectMenu";
import { panelCardStyle, smallButtonStyle as smallButton } from "../../styles/shared";

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

// 부서 관리: 부서 만들기·이름 바꾸기·지우기, 직원 부서 배정. 부서 이름을 바꾸면 소속 직원의 부서도 따라간다.
export function DepartmentAdminPage() {
  const [org, setOrg] = useState<Organization | null>(null);
  const [users, setUsers] = useState<UserSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // 직원 배정 표 필터: "" = 전체, "none" = 미배정, 그 밖에는 부서 id
  const [filter, setFilter] = useState("");

  const reload = useCallback(() => {
    return Promise.all([fetchAdminOrganization(), apiJson<UserSummary[]>("/admin/users")])
      .then(([o, u]) => {
        setOrg(o);
        // 직원·팀장·관리자만 배정 대상
        setUsers(u.filter((x) => x.roles.some((r) => r === "ROLE_EMPLOYEE" || r === "ROLE_MANAGER" || r === "ROLE_ADMIN")));
        setError(null);
      })
      .catch((err) => setError(errorMessage(err, "부서 정보를 불러오지 못했습니다.")));
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function run(task: () => Promise<unknown>, fallback: string) {
    setBusy(true);
    try {
      await task();
      await reload();
    } catch (err) {
      setError(errorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  }

  function create(e: FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    void run(async () => {
      await createDepartment(name);
      setNewName("");
    }, "부서를 만들지 못했습니다.");
  }

  function saveRename(e: FormEvent) {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    const { id, name } = editing;
    void run(async () => {
      await renameDepartment(id, name.trim());
      setEditing(null);
    }, "이름을 바꾸지 못했습니다.");
  }

  function remove(id: number, name: string) {
    if (!window.confirm(`"${name}" 부서를 지울까요?\n사람이 남아 있으면 지워지지 않습니다.`)) return;
    void run(() => deleteDepartment(id), "부서를 지우지 못했습니다.");
  }

  function assign(user: UserSummary, value: string) {
    const departmentId = value === "" ? null : Number(value);
    void run(() => assignDepartment(user.id, departmentId), "부서를 배정하지 못했습니다.");
  }

  const departments = org?.departments ?? [];
  const filterName = filter === "" || filter === "none" ? null : departments.find((d) => String(d.id) === filter)?.name ?? null;
  const visibleUsers = (users ?? []).filter((u) => {
    if (filter === "") return true;
    if (filter === "none") return !departments.some((d) => d.name === u.department);
    return u.department === filterName;
  });

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 48px" }}>
        <h1 style={{ margin: "0 0 16px", fontSize: 22, color: "var(--color-text)" }}>부서 관리</h1>
        {error && <p style={{ margin: "0 0 12px", color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}
        {org === null || users === null ? (
          !error && <LogoLoader />
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.4fr)", gap: 20, alignItems: "start" }} className="leave-top">
            {/* 부서 목록 */}
            <section style={{ ...panelCardStyle, display: "flex", flexDirection: "column", gap: 12 }} aria-label="부서 목록">
              <h2 style={{ margin: 0, fontSize: 16, color: "var(--color-text)" }}>부서</h2>
              <form onSubmit={create} style={{ display: "flex", gap: 8 }} aria-label="부서 만들기">
                <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={50} placeholder="새 부서 이름" aria-label="새 부서 이름" style={inputStyle} />
                <button type="submit" disabled={busy || !newName.trim()} style={{ ...smallButton, backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", border: "none", opacity: busy || !newName.trim() ? 0.6 : 1 }}>
                  추가
                </button>
              </form>
              {departments.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-muted)" }}>아직 부서가 없습니다.</p>
              ) : (
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                  {departments.map((d) => (
                    <li key={d.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 8, border: "1px solid var(--color-border)" }}>
                      {editing?.id === d.id ? (
                        <form onSubmit={saveRename} style={{ display: "flex", gap: 6, flex: 1 }} aria-label={`${d.name} 이름 바꾸기`}>
                          <input autoFocus value={editing.name} onChange={(e) => setEditing({ id: d.id, name: e.target.value })} maxLength={50} aria-label="부서 이름" style={inputStyle} />
                          <button type="submit" disabled={busy || !editing.name.trim()} style={smallButton}>
                            저장
                          </button>
                          <button type="button" onClick={() => setEditing(null)} style={smallButton}>
                            취소
                          </button>
                        </form>
                      ) : (
                        <>
                          <span style={{ flex: 1, fontSize: 14, color: "var(--color-text)" }}>
                            {d.name} <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{d.members.length}명</span>
                          </span>
                          <button type="button" onClick={() => setEditing({ id: d.id, name: d.name })} disabled={busy} style={smallButton} aria-label={`${d.name} 이름 바꾸기`}>
                            이름 변경
                          </button>
                          <button type="button" onClick={() => remove(d.id, d.name)} disabled={busy || d.members.length > 0} title={d.members.length > 0 ? "사람이 있는 부서는 지울 수 없습니다" : undefined} style={{ ...smallButton, borderColor: "var(--color-danger)", color: "var(--color-danger)", opacity: d.members.length > 0 ? 0.5 : 1 }} aria-label={`${d.name} 삭제`}>
                            삭제
                          </button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 직원 배정 */}
            <section style={{ ...panelCardStyle, padding: 0 }} aria-label="직원 부서 배정">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "12px 20px", borderBottom: "1px solid var(--color-border)" }}>
                <h2 style={{ margin: 0, fontSize: 16, color: "var(--color-text)" }}>
                  직원 배정 <span style={{ fontSize: 12, fontWeight: 500, color: "var(--color-text-muted)" }}>{visibleUsers.length}명</span>
                </h2>
                {/* 맨 오른쪽: 부서를 고르면 그 부서 사람만 보인다 */}
                <SelectMenu
                  ariaLabel="부서별 보기"
                  value={filter}
                  onChange={setFilter}
                  minWidth={150}
                  options={[
                    { value: "", label: "전체 부서" },
                    ...departments.map((d) => ({ value: String(d.id), label: `${d.name} (${d.members.length})` })),
                    { value: "none", label: "미배정" },
                  ]}
                />
              </div>
              <div>
                {/* 좁은 화면에서는 줄마다 [이름 / 역할] 과 부서 선택을 두 칸으로 놓는다 (index.css .dept-assign-table) */}
                <table className="dept-assign-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ color: "var(--color-text-muted)", fontSize: 12 }}>
                      <th style={thStyle}>이름</th>
                      <th style={thStyle}>아이디</th>
                      <th style={thStyle}>역할</th>
                      <th style={thStyle}>부서</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleUsers.length === 0 && (
                      <tr className="dept-empty">
                        <td colSpan={4} style={{ ...tdStyle, textAlign: "center", color: "var(--color-text-muted)", padding: 24 }}>
                          해당하는 직원이 없습니다.
                        </td>
                      </tr>
                    )}
                    {visibleUsers.map((u) => {
                      const current = departments.find((d) => d.name === u.department)?.id ?? "";
                      const roleLabel = u.roles.includes("ROLE_ADMIN") ? "관리자" : u.roles.includes("ROLE_MANAGER") ? "팀장" : "직원";
                      return (
                        <tr key={u.id} style={{ borderTop: "1px solid var(--color-border)" }}>
                          <td className="dept-col-name" style={tdStyle}>{u.fullName}</td>
                          <td className="dept-col-username" style={{ ...tdStyle, color: "var(--color-text-muted)" }}>{u.username}</td>
                          <td className="dept-col-role" style={tdStyle}>{roleLabel}</td>
                          <td className="dept-col-select" style={tdStyle}>
                            <SelectMenu
                              ariaLabel={`${u.fullName} 부서`}
                              value={String(current)}
                              onChange={(v) => assign(u, v)}
                              disabled={busy}
                              minWidth={140}
                              options={[{ value: "", label: "미배정" }, ...departments.map((d) => ({ value: String(d.id), label: d.name }))]}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "7px 10px",
  fontSize: 13,
  borderRadius: 8,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-bg)",
  color: "var(--color-text)",
};
const thStyle: CSSProperties = { textAlign: "left", fontWeight: 600, padding: "10px 16px", whiteSpace: "nowrap" };
const tdStyle: CSSProperties = { padding: "8px 16px", color: "var(--color-text)", verticalAlign: "middle", whiteSpace: "nowrap" };
