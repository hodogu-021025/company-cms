import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../../api/client";
import { approveCorrection, fetchCorrectionApprovals, formatClock, formatOvertimeEnd, rejectCorrection, type AttendanceCorrection } from "../../api/attendance";
import { onNotificationsChanged } from "../../api/notifications";
import { formatDateTime } from "../../lib/format";
import { panelCardStyle, smallButtonStyle as smallButton } from "../../styles/shared";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

// "2026-09-14" → "9월 14일 (월)"
export function formatWorkDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${m}월 ${d}일 (${WEEKDAYS[new Date(y, m - 1, d).getDay()]})`;
}

// 출근~퇴근 "09:00 ~ 18:00" (퇴근이 없으면 출근만)
export function formatSpan(clockIn: string, clockOut: string | null): string {
  return clockOut ? `${formatClock(clockIn)} ~ ${formatClock(clockOut)}` : `${formatClock(clockIn)} ~`;
}

// 지금 기록: "09:40 ~ 18:00 · 초과 근무 19:00 ~ 24:00" (초과 근무만 한 날은 초과 근무 구간만)
export function describeRecord(before: NonNullable<AttendanceCorrection["before"]>, workDate: string): string {
  const parts: string[] = [];
  if (!before.overtimeOnly) parts.push(formatSpan(before.clockIn, before.clockOut));
  if (before.overtimeStart) {
    parts.push(`초과 근무 ${formatClock(before.overtimeStart)} ~ ${before.overtimeEnd ? formatOvertimeEnd(before.overtimeEnd, workDate) : ""}`.trimEnd());
  } else if (before.overtimeEnd) {
    // 승인된 요청에 남은 덮어쓰기 전 기록은 초과 근무 시작 없이 종료만 있다
    parts.push(`초과 근무 종료 ${formatOvertimeEnd(before.overtimeEnd, workDate)}`);
  }
  return parts.join(" · ");
}

// 요청한 시각: "09:00 ~ 18:00 · 초과 근무 종료 21:30". 퇴근을 비워 둔 요청은 지금 퇴근 시각을 이어 쓴다
export function describeRequest(item: Pick<AttendanceCorrection, "clockIn" | "clockOut" | "overtimeEnd" | "before">): string {
  const parts: string[] = [];
  if (item.clockIn) parts.push(formatSpan(item.clockIn, item.clockOut ?? item.before?.clockOut ?? null));
  if (item.overtimeEnd) parts.push(`초과 근무 종료 ${formatClock(item.overtimeEnd)}`);
  return parts.join(" · ");
}

// 팀 근태 화면 아래의 "근태 정정 요청": 팀장은 같은 부서 사람의, 관리자는 모든 결정할 요청을 본다.
// 지금 기록과 요청한 시각을 나란히 보여주고, 반려는 사유가 필요하다
export function CorrectionApprovals({ onDecided }: { onDecided?: () => void }) {
  const [items, setItems] = useState<AttendanceCorrection[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<{ id: number; note: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const reload = useCallback(
    () =>
      fetchCorrectionApprovals()
        .then((list) => {
          setItems(list);
          setError(null);
        })
        .catch((err) => setError(errorMessage(err, "정정 요청을 불러오지 못했습니다."))),
    [],
  );

  useEffect(() => {
    void reload();
    // 다른 사람이 요청하거나 다른 결정권자가 처리하면 서버 신호로 다시 읽는다
    return onNotificationsChanged(() => void reload());
  }, [reload]);

  async function decide(item: AttendanceCorrection, action: "approve" | "reject") {
    setBusyId(item.id);
    try {
      if (action === "approve") await approveCorrection(item.id);
      else await rejectCorrection(item.id, rejecting?.note.trim() ?? "");
      setRejecting(null);
      onDecided?.();
      await reload();
    } catch (err) {
      setError(errorMessage(err, action === "approve" ? "승인하지 못했습니다." : "반려하지 못했습니다."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-label="근태 정정 요청" style={{ marginTop: 28 }}>
      <h2 style={{ margin: "0 0 12px", fontSize: 17, color: "var(--color-text)" }}>
        근태 정정 요청
        {items && items.length > 0 && <span style={{ marginLeft: 8, fontSize: 14, color: "var(--color-danger)" }}>{items.length}건</span>}
      </h2>
      {error && <p style={{ margin: "0 0 12px", color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}
      {items !== null && items.length === 0 ? (
        <div style={{ ...panelCardStyle, textAlign: "center", color: "var(--color-text-muted)", fontSize: 14 }}>처리할 정정 요청이 없습니다.</div>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
          {(items ?? []).map((item) => {
            const busy = busyId === item.id;
            const isRejecting = rejecting?.id === item.id;
            return (
              <li key={item.id} aria-label={`${item.requesterName} ${item.workDate} 정정 요청`} style={{ ...panelCardStyle, display: "flex", flexDirection: "column", gap: 8 }}>
                <strong style={{ fontSize: 15, color: "var(--color-text)" }}>
                  {item.requesterName}
                  {item.department && <span style={{ fontWeight: 500, color: "var(--color-text-muted)" }}> · {item.department}</span>}
                </strong>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 14, color: "var(--color-text)", fontVariantNumeric: "tabular-nums" }}>
                  <span style={{ fontWeight: 600 }}>{formatWorkDate(item.workDate)}</span>
                  <span style={{ color: "var(--color-text-muted)" }}>
                    {item.before ? `기존 ${describeRecord(item.before, item.workDate)}` : "기록 없음"}
                  </span>
                  <span style={{ color: "var(--color-text-muted)" }}>→</span>
                  <span style={{ fontWeight: 700, color: "var(--color-primary)" }}>
                    {describeRequest(item)}
                  </span>
                </div>
                <span style={{ fontSize: 13, color: "var(--color-text)", whiteSpace: "pre-wrap" }}>{item.reason}</span>
                <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>요청 {formatDateTime(item.createdAt)}</span>
                {isRejecting ? (
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <input
                      autoFocus
                      value={rejecting.note}
                      onChange={(e) => setRejecting({ id: item.id, note: e.target.value })}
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
                      onClick={() => void decide(item, "reject")}
                      disabled={busy || !rejecting.note.trim()}
                      style={{ ...smallButton, border: "none", backgroundColor: "var(--color-danger)", color: "var(--color-primary-text)", opacity: busy || !rejecting.note.trim() ? 0.6 : 1 }}
                    >
                      반려 확정
                    </button>
                  </div>
                ) : (
                  <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                    <button type="button" onClick={() => setRejecting({ id: item.id, note: "" })} disabled={busy} style={{ ...smallButton, borderColor: "var(--color-danger)", color: "var(--color-danger)" }}>
                      반려
                    </button>
                    <button type="button" onClick={() => void decide(item, "approve")} disabled={busy} style={{ ...smallButton, border: "none", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)" }}>
                      승인
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
