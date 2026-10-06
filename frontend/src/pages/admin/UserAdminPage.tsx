import { useEffect, useState, type CSSProperties } from "react";
import { ApiError, apiJson } from "../../api/client";
import type { UserSummary } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { TIER_LABEL, TIER_ORDER, arrangeUsers, roleTier, type RoleTier } from "../../lib/userTiers";
import { SelectMenu } from "../../components/SelectMenu";
import { Pagination } from "../../components/Pagination";
import { EmptyStateCard } from "../../components/EmptyStateCard";
import { LineIcon } from "../../components/LineIcon";
import type { PageResponse } from "../../api/types";
import { formatDateTime } from "../../lib/format";

// 계정 목록 한 페이지 (다른 목록과 같은 10건)
const PAGE_SIZE = 10;
// 아이디 왼쪽의 이메일 인증 체크 자리 (아이콘 14px + 간격 6px). 머리글 "아이디"도 이만큼 들여 시작 위치를 맞춘다
const CHECK_SLOT = 20;

// 권한 등급 색: 관리자 보라, 팀장 파랑, 직원 초록, 회원 회색 (테마 변수라 다크 모드에서도 맞춰진다)
const TIER_COLOR: Record<RoleTier, string> = {
  admin: "var(--color-accent)",
  manager: "var(--color-primary)",
  employee: "var(--color-success)",
  member: "var(--color-text-muted)",
};

// 등급을 바꿀 때 확인 창에 덧붙이는 설명: 그 등급이 되면 무엇이 달라지는지
const TIER_NOTE: Record<RoleTier, string> = {
  member: "\n인트라넷에 들어갈 수 없게 되고, 부서 배정도 해제됩니다.",
  employee: "\n인트라넷을 쓸 수 있습니다. 팀장·관리자 권한이 있었다면 빠집니다.",
  manager: "\n같은 부서 직원의 휴가를 1차 승인합니다.",
  admin: "\n모든 관리 화면을 쓸 수 있습니다.",
};
const STATUS_LABEL: Record<string, string> = { ACTIVE: "정상", LOCKED: "잠김", INACTIVE: "비활성" };

const thStyle: CSSProperties = { padding: "10px 12px", fontSize: 13, fontWeight: 600, color: "var(--color-text-muted)", textAlign: "left", whiteSpace: "nowrap" };
// 짧은 값(아이디·이름·전화번호·부서·상태)은 줄바꿈하지 않는다. 긴 이메일만 칸 안에서 줄을 바꾼다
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
// 관리자 전용 계정 관리: 전체 계정 목록, 권한 등급(회원·직원·팀장·관리자) 변경, 잠금·잠금 해제, 계정 삭제. 계정은 회원가입으로만 생긴다.
// 백엔드 /api/admin/users 를 그대로 쓴다. 자기 자신의 관리자 권한은 여기서 내리지 못하게 막는다.
export function UserAdminPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<UserSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [tierFilter, setTierFilter] = useState<RoleTier | "all">("all");
  // 계정 목록은 한 번에 모두 받아 화면에서 10건씩 나눠 보여준다 (0부터)
  const [page, setPage] = useState(0);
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

  // 권한 등급을 바꾼다 (서버가 한 번에 맞춘다). 무엇이 함께 바뀌는지 보여 주고 확인을 받는다
  function changeTier(target: UserSummary, next: RoleTier) {
    const before = roleTier(target.roles);
    if (next === before) return;
    if (!window.confirm(`${target.fullName}(${target.username}) 계정의 권한을 ${TIER_LABEL[before]} → ${TIER_LABEL[next]}(으)로 바꿀까요?${TIER_NOTE[next]}`)) return;
    void run(
      target.id,
      () => apiJson<void>(`/admin/users/${target.id}/tier`, { method: "PUT", body: JSON.stringify({ tier: next.toUpperCase() }) }),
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

  const arranged = users ? arrangeUsers(users, tierFilter) : [];
  const totalPages = Math.ceil(arranged.length / PAGE_SIZE);
  // 마지막 페이지의 계정을 지워 페이지가 줄었으면 남은 마지막 페이지를 보여준다
  const currentPage = Math.min(page, Math.max(totalPages - 1, 0));
  const pageUsers = arranged.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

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
              onChange={(value) => {
                setTierFilter(value);
                setPage(0);
              }}
              ariaLabel="권한별 보기"
              minWidth={120}
              options={[{ value: "all", label: "전체" }, ...TIER_ORDER.map((tier) => ({ value: tier, label: TIER_LABEL[tier] }))]}
            />
          </div>
        </div>
        <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--color-text-muted)" }}>
          권한 칸에서 회원·직원·팀장·관리자 중 하나를 고르면 바뀝니다. 직원도 먼저 회원가입한 뒤 여기서 권한을 받습니다.
        </p>


        {error && <p style={{ color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}
        {users === null && !error && <LogoLoader />}

        {users && arranged.length === 0 && (
          <EmptyStateCard>{tierFilter === "all" ? "아직 계정이 없습니다." : `${TIER_LABEL[tierFilter]} 계정이 없습니다.`}</EmptyStateCard>
        )}
        {users && arranged.length > 0 && (
          <div className="user-admin-table" style={{ border: "1px solid var(--color-border)", borderRadius: 12 }}>
            {/* 이름·이메일·전화번호를 칸마다 펼쳐 둔다. 표가 다 들어가지 않는 좁은 화면에서만 카드 안에서 가로로 넘기고,
                넓은 화면에서는 아래쪽 줄의 권한 드롭다운 목록이 표 밖으로 펼쳐지도록 넘김을 두지 않는다 (index.css .user-admin-table) */}
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 900 }}>
              <thead>
                <tr style={{ backgroundColor: "var(--color-button-bg)" }}>
                  {/* 아이디 글자와 시작 위치를 맞춘다: 칸 여백 12px + 체크 표시 자리 14px + 간격 6px */}
                  <th style={{ ...thStyle, paddingLeft: 12 + CHECK_SLOT }}>아이디</th>
                  <th style={thStyle}>이름</th>
                  <th style={thStyle}>이메일</th>
                  <th style={thStyle}>전화번호</th>
                  <th style={thStyle}>부서</th>
                  <th style={thStyle}>상태</th>
                  <th style={thStyle}>권한</th>
                  <th style={thStyle}>관리</th>
                </tr>
              </thead>
              <tbody>
                {pageUsers.map((u) => {
                  const isSelf = me?.userId === u.id;
                  const isAdmin = u.roles.includes("ROLE_ADMIN");
                  const busy = busyId === u.id;
                  const tier = roleTier(u.roles);
                  return (
                    <tr key={u.id} style={{ borderTop: "1px solid var(--color-border)" }}>
                      <td style={{ ...tdStyle, fontWeight: 600 }}>
                        {/* 이메일 인증을 마친 계정만 체크 표시. 없는 줄도 같은 자리를 비워 두어 아이디가 한 줄로 맞는다 */}
                        <span style={{ display: "inline-flex", width: CHECK_SLOT - 6, marginRight: 6, verticalAlign: "middle", color: "var(--color-success)" }}>
                          {u.emailVerified && <LineIcon name="check" size={14} label="이메일 인증 완료" />}
                        </span>
                        {u.username}
                        {isSelf && <span style={{ marginLeft: 6, fontSize: 11, color: "var(--color-text-muted)" }}>(나)</span>}
                      </td>
                      <td style={tdStyle}>{u.fullName}</td>
                      {/* 이메일은 길 수 있어 칸 안에서 줄을 바꾼다 */}
                      <td style={{ ...tdStyle, whiteSpace: "normal", wordBreak: "break-all", color: "var(--color-text-muted)" }}>{u.email}</td>
                      <td style={{ ...tdStyle, color: "var(--color-text-muted)" }}>{u.phoneNumber || "-"}</td>
                      <td style={{ ...tdStyle, color: "var(--color-text-muted)" }}>{u.department || "-"}</td>
                      <td style={{ ...tdStyle, color: u.status === "LOCKED" ? "var(--color-danger)" : "var(--color-text-muted)", fontWeight: u.status === "LOCKED" ? 700 : 500 }}>
                        {STATUS_LABEL[u.status] ?? u.status}
                      </td>
                      {/* 권한은 회원 < 직원 < 팀장 < 관리자 등급 하나로 보여 주고 고친다. 자기 관리자 권한은 내릴 수 없다 */}
                      <td style={tdStyle}>
                        <span title={isSelf && isAdmin ? "자신의 관리자 권한은 내릴 수 없습니다" : undefined}>
                          <SelectMenu<RoleTier>
                            ariaLabel={`${u.fullName} 권한`}
                            value={tier}
                            onChange={(next) => changeTier(u, next)}
                            disabled={busy || (isSelf && isAdmin)}
                            size="small"
                            minWidth={72}
                            options={TIER_ORDER.map((t) => ({ value: t, label: TIER_LABEL[t], color: TIER_COLOR[t] }))}
                          />
                        </span>
                      </td>
                      <td style={tdStyle}>
                        <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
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
        {users && <Pagination page={currentPage} totalPages={totalPages} onChange={setPage} />}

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
      {result && result.content.length === 0 && <EmptyStateCard>아직 기록이 없습니다.</EmptyStateCard>}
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
