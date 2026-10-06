import { useEffect, useState, type CSSProperties } from "react";
import { ApiError, apiJson } from "../../api/client";
import type { UserSummary } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { TIER_LABEL, TIER_ORDER, arrangeUsers, type RoleTier } from "../../lib/userTiers";
import { SelectMenu } from "../../components/SelectMenu";
import { Pagination } from "../../components/Pagination";
import type { PageResponse } from "../../api/types";
import { formatDateTime } from "../../lib/format";

const ROLE_LABEL: Record<string, string> = { ROLE_MEMBER: "회원", ROLE_EMPLOYEE: "직원", ROLE_MANAGER: "팀장", ROLE_ADMIN: "관리자" };
const STATUS_LABEL: Record<string, string> = { ACTIVE: "정상", LOCKED: "잠김", INACTIVE: "비활성" };

const thStyle: CSSProperties = { padding: "10px 12px", fontSize: 13, fontWeight: 600, color: "var(--color-text-muted)", textAlign: "left", whiteSpace: "nowrap" };
// 짧은 값(아이디·이름·부서·상태)은 줄바꿈하지 않는다. 폭이 모자라면 관리 버튼 칸이 줄을 바꿔 받는다
const tdStyle: CSSProperties = { padding: "10px 12px", fontSize: 13, color: "var(--color-text)", verticalAlign: "middle", whiteSpace: "nowrap" };
const smallButton: CSSProperties = {
  padding: "4px 10px",
  fontSize: 12,
  fontWeight: 600,
  borderRadius: 6,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-text)",
  cursor: "pointer",
  whiteSpace: "nowrap",
};

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}
// 관리자 전용 계정 관리: 전체 계정 목록, 직원/관리자 권한 부여·회수, 잠금·잠금 해제, 계정 삭제. 계정은 회원가입으로만 생긴다.
// 백엔드 /api/admin/users 를 그대로 쓴다. 자기 자신의 관리자 권한은 여기서 회수하지 못하게 막는다.
export function UserAdminPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<UserSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [tierFilter, setTierFilter] = useState<RoleTier | "all">("all");
  // 관리 기록: 계정·부서·공휴일·게시판을 누가 언제 바꿨는지 (최신이 먼저, 10건씩)
  const [auditKey, setAuditKey] = useState(0);
  // 값을 올리면 목록을 다시 불러온다 (권한 변경·잠금 해제·삭제 후)
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let cancelled = false;
    apiJson<UserSummary[]>("/admin/users")
      .then((list) => {
        if (cancelled) return;
        setUsers(list);
        setError(null);
      })
      .catch((err) => !cancelled && setError(errorMessage(err, "계정 목록을 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  async function run(id: number, action: () => Promise<void>, fallback: string) {
    setBusyId(id);
    setError(null);
    try {
      await action();
      reload();
    } catch (err) {
      setError(errorMessage(err, fallback));
    } finally {
      setBusyId(null);
      // 성공·실패와 상관없이 관리 기록을 다시 읽는다 (방금 한 일이 맨 위에 보이게)
      setAuditKey((k) => k + 1);
    }
  }

  function toggleRole(target: UserSummary, roleName: string) {
    const has = target.roles.includes(roleName);
    const label = ROLE_LABEL[roleName];
    // 직원 권한을 빼면 팀장 권한도 함께 빠진다 (서버가 같이 뺀다)
    const alsoManager = has && roleName === "ROLE_EMPLOYEE" && target.roles.includes("ROLE_MANAGER") ? "\n팀장 권한도 함께 회수됩니다." : "";
    if (!window.confirm(`${target.fullName}(${target.username}) 계정의 ${label} 권한을 ${has ? "회수" : "부여"}할까요?${alsoManager}`)) return;
    void run(
      target.id,
      () =>
        has
          ? apiJson<void>(`/admin/users/${target.id}/roles/${roleName}`, { method: "DELETE" })
          : apiJson<void>(`/admin/users/${target.id}/roles`, { method: "POST", body: JSON.stringify({ roleName }) }),
      "권한을 변경하지 못했습니다.",
    );
  }

  function lock(target: UserSummary) {
    if (!window.confirm(`${target.username} 계정을 잠글까요?\n잠긴 동안에는 로그인할 수 없고, 이미 로그인한 세션도 바로 끊깁니다.`)) return;
    void run(target.id, () => apiJson<void>(`/admin/users/${target.id}/lock`, { method: "POST" }), "계정을 잠그지 못했습니다.");
  }

  function unlock(target: UserSummary) {
    void run(target.id, () => apiJson<void>(`/admin/users/${target.id}/unlock`, { method: "POST" }), "잠금을 해제하지 못했습니다.");
  }

  function remove(target: UserSummary) {
    if (!window.confirm(`${target.fullName}(${target.username}) 계정을 삭제할까요?
되돌릴 수 없습니다. 이 계정이 남긴 문의는 남고, 작성자 연결만 끊깁니다.
근태·휴가 기록이나 글·댓글이 있는 계정은 삭제할 수 없습니다. 퇴사 처리는 잠금을 사용하세요.`)) return;
    void run(target.id, () => apiJson<void>(`/admin/users/${target.id}`, { method: "DELETE" }), "계정을 삭제하지 못했습니다.");
  }

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 8 }}>
          <h1 style={{ margin: 0, color: "var(--color-text)" }}>계정 관리</h1>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {/* 다른 관리 화면과 같은 드롭다운 (브라우저 기본 select 대신) */}
            <SelectMenu<RoleTier | "all">
              value={tierFilter}
              onChange={setTierFilter}
              ariaLabel="권한별 보기"
              minWidth={120}
              options={[{ value: "all", label: "전체" }, ...TIER_ORDER.map((tier) => ({ value: tier, label: TIER_LABEL[tier] }))]}
            />
          </div>
        </div>
        <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--color-text-muted)" }}>
          권한 버튼을 눌러 직원·관리자 권한을 부여하거나 회수합니다. 직원도 먼저 회원가입한 뒤 여기서 권한을 받습니다.
        </p>


        {error && <p style={{ color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}
        {users === null && !error && <LogoLoader />}

        {users && (
          <div style={{ overflowX: "auto", border: "1px solid var(--color-border)", borderRadius: 12 }}>
            {/* 표는 화면 폭에 맞춰 줄어들고 관리 버튼이 칸 안에서 줄을 바꾼다 (예전에는 최소 폭 820px 에 묶여 좁은 화면에서
                버튼이 카드 밖으로 밀려났다). 휴대폰처럼 아주 좁을 때만 카드 안에서 가로로 넘긴다 */}
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 600 }}>
              <thead>
                <tr style={{ backgroundColor: "var(--color-button-bg)" }}>
                  <th style={thStyle}>아이디</th>
                  <th style={thStyle}>세부사항</th>
                  <th style={thStyle}>부서</th>
                  <th style={thStyle}>상태</th>
                  <th style={thStyle}>권한</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>관리</th>
                </tr>
              </thead>
              <tbody>
                {arrangeUsers(users, tierFilter).map((u) => {
                  const isSelf = me?.userId === u.id;
                  const isEmployee = u.roles.includes("ROLE_EMPLOYEE");
                  const isManager = u.roles.includes("ROLE_MANAGER");
                  const isAdmin = u.roles.includes("ROLE_ADMIN");
                  const busy = busyId === u.id;
                  return (
                    <tr key={u.id} style={{ borderTop: "1px solid var(--color-border)" }}>
                      <td style={{ ...tdStyle, fontWeight: 600 }}>
                        {u.username}
                        {isSelf && <span style={{ marginLeft: 6, fontSize: 11, color: "var(--color-text-muted)" }}>(나)</span>}
                      </td>
                      <td style={tdStyle}>
                        <UserDetailTip user={u} />
                      </td>
                      <td style={{ ...tdStyle, color: "var(--color-text-muted)" }}>{u.department || "-"}</td>
                      <td style={{ ...tdStyle, color: u.status === "LOCKED" ? "var(--color-danger)" : "var(--color-text-muted)", fontWeight: u.status === "LOCKED" ? 700 : 500 }}>
                        {STATUS_LABEL[u.status] ?? u.status}
                      </td>
                      <td style={{ ...tdStyle, whiteSpace: "normal" }}>
                        <span style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          {u.roles.map((r) => (
                            <span
                              key={r}
                              style={{
                                padding: "2px 8px",
                                fontSize: 11,
                                fontWeight: 600,
                                whiteSpace: "nowrap",
                                borderRadius: 999,
                                border: "1px solid var(--color-border)",
                                color: r === "ROLE_ADMIN" ? "var(--color-primary)" : "var(--color-text)",
                              }}
                            >
                              {ROLE_LABEL[r] ?? r}
                            </span>
                          ))}
                        </span>
                      </td>
                      {/* 좁은 화면에서도 버튼이 한 줄에 하나씩 쌓이지 않게 두 줄 정도 들어갈 폭은 둔다 */}
                      <td style={{ ...tdStyle, textAlign: "right", whiteSpace: "normal", minWidth: 250 }}>
                        <span style={{ display: "inline-flex", gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
                          <button type="button" disabled={busy} onClick={() => toggleRole(u, "ROLE_EMPLOYEE")} style={smallButton}>
                            {isEmployee ? "직원 회수" : "직원 부여"}
                          </button>
                          {/* 팀장: 같은 부서 직원의 휴가를 1차 승인한다. 직원 권한이 있어야 인트라넷에 들어올 수 있다 */}
                          <button
                            type="button"
                            disabled={busy || (!isEmployee && !isManager)}
                            title={!isEmployee && !isManager ? "직원 권한을 먼저 부여하세요" : undefined}
                            onClick={() => toggleRole(u, "ROLE_MANAGER")}
                            style={{ ...smallButton, opacity: !isEmployee && !isManager ? 0.5 : 1 }}
                          >
                            {isManager ? "팀장 회수" : "팀장 부여"}
                          </button>
                          <button
                            type="button"
                            disabled={busy || (isSelf && isAdmin)}
                            title={isSelf && isAdmin ? "자신의 관리자 권한은 회수할 수 없습니다" : undefined}
                            onClick={() => toggleRole(u, "ROLE_ADMIN")}
                            style={{ ...smallButton, opacity: isSelf && isAdmin ? 0.5 : 1 }}
                          >
                            {isAdmin ? "관리자 회수" : "관리자 부여"}
                          </button>
                          {u.status === "LOCKED" ? (
                            <button type="button" disabled={busy} onClick={() => unlock(u)} style={{ ...smallButton, borderColor: "var(--color-danger)", color: "var(--color-danger)" }}>
                              잠금 해제
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy || isSelf}
                              title={isSelf ? "자신의 계정은 잠글 수 없습니다" : undefined}
                              onClick={() => lock(u)}
                              style={{ ...smallButton, opacity: isSelf ? 0.5 : 1 }}
                            >
                              잠금
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy || isSelf}
                            title={isSelf ? "자신의 계정은 삭제할 수 없습니다" : undefined}
                            onClick={() => remove(u)}
                            style={{ ...smallButton, borderColor: "var(--color-danger)", color: "var(--color-danger)", opacity: isSelf ? 0.5 : 1 }}
                          >
                            삭제
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <AuditLog reloadKey={auditKey} />
      </div>
    </div>
  );
}

interface AuditEntry {
  id: number;
  actorName: string;
  action: string;
  target: string;
  detail: string | null;
  createdAt: string;
}

// 관리 기록 표. 권한 부여·회수, 잠금, 삭제, 부서·공휴일·게시판 변경이 최신 순으로 쌓인다
function AuditLog({ reloadKey }: { reloadKey: number }) {
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<PageResponse<AuditEntry> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    apiJson<PageResponse<AuditEntry>>(`/admin/audit-logs?page=${page}`)
      .then((res) => {
        if (cancelled) return;
        setResult(res);
        setError(null);
      })
      .catch((err) => !cancelled && setError(errorMessage(err, "관리 기록을 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [page, reloadKey]);

  return (
    <section aria-label="관리 기록" style={{ marginTop: 32 }}>
      <h2 style={{ margin: "0 0 4px", fontSize: 17, color: "var(--color-text)" }}>관리 기록</h2>
      <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--color-text-muted)" }}>계정 권한·잠금·삭제와 부서·공휴일·게시판 변경을 누가 언제 했는지 남습니다.</p>
      {error && <p style={{ color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}
      {result && result.content.length === 0 && <p style={{ fontSize: 14, color: "var(--color-text-muted)" }}>아직 기록이 없습니다.</p>}
      {result && result.content.length > 0 && (
        <div style={{ overflowX: "auto", border: "1px solid var(--color-border)", borderRadius: 12 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 600 }}>
            <thead>
              <tr style={{ backgroundColor: "var(--color-button-bg)" }}>
                <th style={thStyle}>시각</th>
                <th style={thStyle}>한 사람</th>
                <th style={thStyle}>한 일</th>
                <th style={thStyle}>대상</th>
                <th style={thStyle}>내용</th>
              </tr>
            </thead>
            <tbody>
              {result.content.map((entry) => (
                <tr key={entry.id} style={{ borderTop: "1px solid var(--color-border)" }}>
                  <td style={{ ...tdStyle, color: "var(--color-text-muted)" }}>{formatDateTime(entry.createdAt)}</td>
                  <td style={tdStyle}>{entry.actorName}</td>
                  <td style={{ ...tdStyle, fontWeight: 600 }}>{entry.action}</td>
                  <td style={tdStyle}>{entry.target}</td>
                  <td style={{ ...tdStyle, whiteSpace: "normal", color: "var(--color-text-muted)" }}>{entry.detail ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {result && result.totalPages > 1 && <Pagination page={result.page} totalPages={result.totalPages} onChange={setPage} />}
    </section>
  );
}

// 이름·이메일·전화번호는 표를 넓히지 않도록 한 칸에 모으고, 커서를 올리거나 포커스하면 말풍선으로 보여준다.
// 표 래퍼가 가로 스크롤(overflow: auto)이라 absolute 말풍선은 아래쪽 행에서 잘리므로, 뷰포트 기준(fixed)으로 띄운다.
function UserDetailTip({ user }: { user: UserSummary }) {
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const rows: [string, string][] = [
    ["이름", user.fullName],
    ["이메일", user.email],
    ["전화번호", user.phoneNumber || "-"],
  ];
  const open = (e: { currentTarget: HTMLElement }) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setAnchor({ x: rect.left, y: rect.bottom + 6 });
  };
  const close = () => setAnchor(null);
  return (
    <span
      className="user-detail"
      tabIndex={0}
      aria-label={`${user.fullName} 세부사항`}
      onMouseEnter={open}
      onMouseLeave={close}
      onFocus={open}
      onBlur={close}
    >
      <span className="user-detail-trigger">{user.fullName}</span>
      {anchor && (
        <span className="user-detail-card" role="tooltip" style={{ left: anchor.x, top: anchor.y }}>
          {rows.map(([label, value]) => (
            <span key={label} className="user-detail-row">
              <span className="user-detail-label">{label}:</span>
              <span>{value}</span>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

