import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../../api/client";
import { LEAVE_TYPE_LABEL, approveLeave, fetchLeaveApprovals, formatLeaveDays, formatLeaveRange, rejectLeave, type LeaveRequest } from "../../api/leaves";
import { useAuth } from "../../auth/AuthContext";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { formatDateTime } from "../../lib/format";
import { panelCardStyle, smallButtonStyle as smallButton } from "../../styles/shared";
import { DecisionTrail, StatusChip } from "../../components/intranet/LeaveBits";

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

// 휴가 승인함: 팀장은 같은 부서의 1차, 관리자는 2차(최종) 신청을 본다.
// 승인·반려 모두 한 번 더 확인하고, 승인 메모는 선택·반려 사유는 필수다.
export function LeaveApprovalPage() {
  const { user } = useAuth();
  const isManager = !!user && user.roles.includes("ROLE_MANAGER");
  const isAdmin = !!user && user.roles.includes("ROLE_ADMIN");
  const canDecide = isManager || isAdmin;
  const [items, setItems] = useState<LeaveRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 메모·사유를 적으며 확정을 기다리는 신청과 진행 중인 신청
  const [composing, setComposing] = useState<{ id: number; action: "approve" | "reject"; note: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const reload = useCallback(() => {
    if (!canDecide) return Promise.resolve();
    return fetchLeaveApprovals()
      .then((list) => {
        setItems(list);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err, "승인할 신청을 불러오지 못했습니다.")));
  }, [canDecide]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function decide(leave: LeaveRequest, action: "approve" | "reject", note: string) {
    setBusyId(leave.id);
    try {
      if (action === "approve") await approveLeave(leave.id, note.trim() || null);
      else await rejectLeave(leave.id, note);
      setComposing(null);
      await reload();
    } catch (err) {
      // 다른 사람이 먼저 처리했거나 잔여가 모자라게 된 경우 등: 목록을 새로 읽고 이유를 보여준다
      setComposing(null);
      await reload();
      setError(errorMessage(err, action === "approve" ? "승인하지 못했습니다." : "반려하지 못했습니다."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 48px" }}>
        <p style={{ margin: "0 0 16px", fontSize: 13, color: "var(--color-text-muted)" }}>
          팀장은 같은 부서 직원의 1차 승인을, 관리자는 최종 승인을 합니다. 1차 승인할 팀장이 없는 신청은 관리자가 바로 결정합니다.
        </p>
        {error && <p style={{ margin: "0 0 12px", color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}

        {!canDecide ? (
          <div style={{ ...panelCardStyle, textAlign: "center", color: "var(--color-text-muted)", fontSize: 14 }}>팀장 또는 관리자만 볼 수 있는 화면입니다.</div>
        ) : items === null ? (
          !error && <LogoLoader />
        ) : items.length === 0 ? (
          <div style={{ ...panelCardStyle, textAlign: "center", color: "var(--color-text-muted)", fontSize: 14 }}>결정할 신청이 없습니다.</div>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
            {items.map((leave) => {
              const busy = busyId === leave.id;
              const open = composing?.id === leave.id ? composing : null;
              // 관리자에게 보이는 팀장 단계 신청 중 자기 부서 1차가 아닌 것(팀장만 없는 부서): 관리자가 바로 최종 결정한다.
              // 팀장이 아닌 관리자에게 보이는 팀장 단계 신청은 모두 이 경우다
              const decidesFinal = leave.step === "ADMIN" || (leave.step === "TEAM_LEAD" && isAdmin && !isManager);
              const approveLabel = decidesFinal ? "최종 승인" : "1차 승인";
              return (
                <li key={leave.id} style={{ ...panelCardStyle, display: "flex", flexDirection: "column", gap: 8 }} aria-label={`${leave.requesterName} ${LEAVE_TYPE_LABEL[leave.type]} 신청`}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 15, color: "var(--color-text)" }}>
                      {leave.requesterName}
                      {leave.department && <span style={{ fontWeight: 500, color: "var(--color-text-muted)" }}> · {leave.department}</span>}
                    </strong>
                    <StatusChip leave={leave} />
                  </div>
                  <span style={{ fontSize: 14, color: "var(--color-text)" }}>
                    {LEAVE_TYPE_LABEL[leave.type]} · {formatLeaveRange(leave)} · {formatLeaveDays(leave.days)}
                  </span>
                  {leave.reason && <span style={{ fontSize: 13, color: "var(--color-text)", whiteSpace: "pre-wrap" }}>{leave.reason}</span>}
                  <DecisionTrail leave={leave} />
                  <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>신청 {formatDateTime(leave.createdAt)}</span>
                  {leave.step === "TEAM_LEAD" && decidesFinal && (
                    <span style={{ fontSize: 12, color: "var(--color-warning)", fontWeight: 600 }}>1차 승인할 팀장이 없어 관리자가 바로 결정합니다.</span>
                  )}
                  {open ? (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <input
                        autoFocus
                        value={open.note}
                        onChange={(e) => setComposing({ ...open, note: e.target.value })}
                        maxLength={200}
                        placeholder={open.action === "reject" ? "반려 사유 (필수)" : "승인 메모 (선택)"}
                        aria-label={open.action === "reject" ? "반려 사유" : "승인 메모"}
                        style={{ flex: 1, minWidth: 200, padding: "8px 10px", fontSize: 13, borderRadius: 8, border: "1px solid var(--color-border)", backgroundColor: "var(--color-bg)", color: "var(--color-text)" }}
                      />
                      <button type="button" onClick={() => setComposing(null)} disabled={busy} style={smallButton}>
                        취소
                      </button>
                      {open.action === "reject" ? (
                        <button
                          type="button"
                          onClick={() => void decide(leave, "reject", open.note)}
                          disabled={busy || !open.note.trim()}
                          style={{ ...smallButton, border: "none", backgroundColor: "var(--color-danger)", color: "var(--color-primary-text)", opacity: busy || !open.note.trim() ? 0.6 : 1 }}
                        >
                          반려 확정
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void decide(leave, "approve", open.note)}
                          disabled={busy}
                          style={{ ...smallButton, border: "none", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", opacity: busy ? 0.6 : 1 }}
                        >
                          {approveLabel} 확정
                        </button>
                      )}
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                      <button type="button" onClick={() => setComposing({ id: leave.id, action: "reject", note: "" })} disabled={busy} style={{ ...smallButton, borderColor: "var(--color-danger)", color: "var(--color-danger)" }}>
                        반려
                      </button>
                      <button type="button" onClick={() => setComposing({ id: leave.id, action: "approve", note: "" })} disabled={busy} style={{ ...smallButton, border: "none", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)" }}>
                        {approveLabel}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
