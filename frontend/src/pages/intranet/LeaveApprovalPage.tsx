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

// 휴가 승인함: 팀장은 같은 부서의 1차, 관리자는 2차(최종) 신청을 본다. 반려는 사유가 필요하다.
export function LeaveApprovalPage() {
  const { user } = useAuth();
  const canDecide = !!user && (user.roles.includes("ROLE_MANAGER") || user.roles.includes("ROLE_ADMIN"));
  const [items, setItems] = useState<LeaveRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 반려 사유를 적는 중인 신청과 진행 중인 신청
  const [rejecting, setRejecting] = useState<{ id: number; note: string } | null>(null);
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

  async function decide(leave: LeaveRequest, action: "approve" | "reject", note: string | null) {
    setBusyId(leave.id);
    try {
      if (action === "approve") await approveLeave(leave.id, note);
      else await rejectLeave(leave.id, note ?? "");
      setRejecting(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err, action === "approve" ? "승인하지 못했습니다." : "반려하지 못했습니다."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 960, margin: "0 auto", padding: "32px 24px 48px" }}>
        <h1 style={{ margin: "0 0 6px", fontSize: 22, color: "var(--color-text)" }}>휴가 승인</h1>
        <p style={{ margin: "0 0 16px", fontSize: 13, color: "var(--color-text-muted)" }}>팀장은 같은 부서 직원의 1차 승인을, 관리자는 최종 승인을 합니다.</p>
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
              const isRejecting = rejecting?.id === leave.id;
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
                  {isRejecting ? (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <input
                        autoFocus
                        value={rejecting.note}
                        onChange={(e) => setRejecting({ id: leave.id, note: e.target.value })}
                        maxLength={200}
                        placeholder="반려 사유 (필수)"
                        aria-label="반려 사유"
                        style={{ flex: 1, minWidth: 200, padding: "8px 10px", fontSize: 13, borderRadius: 8, border: "1px solid var(--color-border)", backgroundColor: "var(--color-bg)", color: "var(--color-text)" }}
                      />
                      <button type="button" onClick={() => setRejecting(null)} disabled={busy} style={smallButton}>
                        취소
                      </button>
                      <button
                        type="button"
                        onClick={() => void decide(leave, "reject", rejecting.note)}
                        disabled={busy || !rejecting.note.trim()}
                        style={{ ...smallButton, border: "none", backgroundColor: "var(--color-danger)", color: "var(--color-primary-text)", opacity: busy || !rejecting.note.trim() ? 0.6 : 1 }}
                      >
                        반려 확정
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                      <button type="button" onClick={() => setRejecting({ id: leave.id, note: "" })} disabled={busy} style={{ ...smallButton, borderColor: "var(--color-danger)", color: "var(--color-danger)" }}>
                        반려
                      </button>
                      <button type="button" onClick={() => void decide(leave, "approve", null)} disabled={busy} style={{ ...smallButton, border: "none", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)" }}>
                        {leave.step === "TEAM_LEAD" ? "1차 승인" : "최종 승인"}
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
