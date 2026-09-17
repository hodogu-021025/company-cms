import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import { countWorkdays, useHolidays } from "../../api/holidays";
import { DatePicker } from "../../components/DatePicker";
import {
  LEAVE_TYPE_LABEL,
  cancelLeave,
  fetchLeaveBalance,
  fetchMyLeaves,
  formatLeaveDays,
  formatLeaveRange,
  isHalfDay,
  requestLeave,
  type LeaveBalance,
  type LeaveRequest,
  type LeaveType,
} from "../../api/leaves";
import type { PageResponse } from "../../api/types";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { Pagination } from "../../components/Pagination";
import { SelectMenu } from "../../components/SelectMenu";
import { formatDateTime } from "../../lib/format";
import { usePageParam } from "../../lib/paging";
import { panelCardStyle, smallButtonStyle as smallButton } from "../../styles/shared";
import { DecisionTrail, StatusChip } from "../../components/intranet/LeaveBits";

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

// 근태 2단계: 연차 잔여, 휴가 신청, 내 신청 목록(10건씩). 승인은 같은 부서 팀장 → 관리자 순서.
export function LeavePage() {
  const [balance, setBalance] = useState<LeaveBalance | null>(null);
  const [list, setList] = useState<PageResponse<LeaveRequest> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { page, goToPage } = usePageParam();

  const reload = useCallback(() => {
    return Promise.all([fetchLeaveBalance(), fetchMyLeaves(page)])
      .then(([b, l]) => {
        setBalance(b);
        setList(l);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err, "휴가 정보를 불러오지 못했습니다.")));
  }, [page]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function cancel(leave: LeaveRequest) {
    const what = leave.status === "APPROVED" ? "승인된 휴가를 취소할까요? 연차가 돌아옵니다." : "이 신청을 취소할까요?";
    if (!window.confirm(`${formatLeaveRange(leave)} ${LEAVE_TYPE_LABEL[leave.type]}\n${what}`)) return;
    try {
      await cancelLeave(leave.id);
      await reload();
    } catch (err) {
      setError(errorMessage(err, "취소하지 못했습니다."));
    }
  }

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 960, margin: "0 auto", padding: "32px 24px 48px" }}>
        <h1 style={{ margin: "0 0 16px", fontSize: 22, color: "var(--color-text)" }}>휴가</h1>
        {error && <p style={{ margin: "0 0 12px", color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}

        {balance === null && !error ? (
          <LogoLoader />
        ) : (
          balance && (
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.4fr)", gap: 20, alignItems: "stretch" }} className="leave-top">
              <BalanceCard balance={balance} />
              <RequestForm onDone={reload} />
            </div>
          )
        )}

        <div style={{ ...panelCardStyle, marginTop: 20, padding: 0, overflow: "hidden" }}>
          <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--color-border)" }}>
            <h2 style={{ margin: 0, fontSize: 17, color: "var(--color-text)" }}>내 신청</h2>
          </div>
          {list === null ? (
            <LogoLoader size={28} style={{ padding: "28px 0" }} />
          ) : list.content.length === 0 ? (
            <p style={{ margin: 0, padding: 28, textAlign: "center", fontSize: 14, color: "var(--color-text-muted)" }}>아직 신청한 휴가가 없습니다.</p>
          ) : (
            <>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {list.content.map((leave) => (
                  <li key={leave.id} style={{ padding: "14px 20px", borderBottom: "1px solid var(--color-border)", display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
                    <div style={{ flex: 1, minWidth: 220, display: "flex", flexDirection: "column", gap: 4 }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <strong style={{ fontSize: 15, color: "var(--color-text)" }}>
                          {LEAVE_TYPE_LABEL[leave.type]} · {formatLeaveRange(leave)}
                        </strong>
                        <span style={{ fontSize: 13, color: "var(--color-text-muted)" }}>{formatLeaveDays(leave.days)}</span>
                        <StatusChip leave={leave} />
                      </span>
                      {leave.reason && <span style={{ fontSize: 13, color: "var(--color-text)", whiteSpace: "pre-wrap" }}>{leave.reason}</span>}
                      <DecisionTrail leave={leave} />
                      <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>신청 {formatDateTime(leave.createdAt)}</span>
                    </div>
                    {leave.cancelable && (
                      <button type="button" onClick={() => void cancel(leave)} style={smallButton} aria-label={`${formatLeaveRange(leave)} ${LEAVE_TYPE_LABEL[leave.type]} 취소`}>
                        취소
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <div style={{ padding: "0 20px 16px" }}>
                <Pagination page={list.page} totalPages={list.totalPages} onChange={goToPage} />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function BalanceCard({ balance }: { balance: LeaveBalance }) {
  // 2×2 타일: 윗줄 부여·사용(일수), 아랫줄 승인 대기·승인(건수)
  const items: [string, string, string][] = [
    ["부여", formatLeaveDays(balance.granted), "var(--color-text)"],
    ["사용", formatLeaveDays(balance.used), "var(--color-danger)"],
    ["승인 대기", `${balance.pendingCount}건`, "#16a34a"],
    ["승인", `${balance.approvedCount}건`, "var(--color-primary)"],
  ];
  return (
    <div style={{ ...panelCardStyle, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14 }}>
      <span style={{ fontSize: 13, color: "var(--color-text-muted)" }}>{balance.year}년 연차</span>
      <span style={{ fontSize: 36, fontWeight: 800, color: "var(--color-primary)", lineHeight: 1 }} aria-label={`남은 연차 ${formatLeaveDays(balance.remaining)}`}>
        {formatLeaveDays(balance.remaining)}
        <span style={{ fontSize: 14, fontWeight: 600, color: "var(--color-text-muted)", marginLeft: 6 }}>남음</span>
      </span>
      <dl style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, margin: 0, padding: 0 }}>
        {items.map(([label, value, color]) => (
          <div key={label} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "10px 6px", borderRadius: 10, backgroundColor: "var(--color-button-bg)" }}>
            <dt style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-muted)", whiteSpace: "nowrap" }}>{label}</dt>
            <dd style={{ margin: 0, fontSize: 18, fontWeight: 800, color, lineHeight: 1.2 }}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function RequestForm({ onDone }: { onDone: () => Promise<unknown> }) {
  const [type, setType] = useState<LeaveType>("ANNUAL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const half = isHalfDay(type);
  // 고른 날짜가 속한 해의 공휴일을 받아 둔다 (차감 일수 미리보기가 서버와 같은 기준이 되도록)
  useHolidays([new Date().getFullYear(), ...[startDate, endDate].filter(Boolean).map((d) => Number(d.slice(0, 4)))]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!startDate || !reason.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await requestLeave({ type, startDate, endDate: half ? null : endDate || null, reason: reason.trim() });
      setStartDate("");
      setEndDate("");
      setReason("");
      await onDone();
    } catch (err) {
      setError(errorMessage(err, "휴가를 신청하지 못했습니다."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ ...panelCardStyle, display: "flex", flexDirection: "column", gap: 10 }} aria-label="휴가 신청">
      <h2 style={{ margin: 0, fontSize: 16, color: "var(--color-text)" }}>휴가 신청</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
        <span style={labelStyle}>
          종류
          <SelectMenu ariaLabel="휴가 종류" value={type} onChange={setType} minWidth={140} options={(Object.keys(LEAVE_TYPE_LABEL) as LeaveType[]).map((t) => ({ value: t, label: LEAVE_TYPE_LABEL[t] }))} />
        </span>
        <label style={labelStyle}>
          {half ? "날짜" : "시작일"}
          <DatePicker value={startDate} onChange={setStartDate} required style={inputStyle} ariaLabel={half ? "날짜" : "시작일"} />
        </label>
        {!half && (
          <label style={labelStyle}>
            종료일
            <DatePicker value={endDate} onChange={setEndDate} min={startDate || undefined} style={inputStyle} ariaLabel="종료일" />
          </label>
        )}
      </div>
      <label style={labelStyle}>
        사유
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={500} rows={2} style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }} aria-label="사유" />
      </label>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: "auto" }}>
        {/* 서버와 같은 기준(주말·공휴일 제외)으로 미리 보여준다. 신청 뒤 숫자가 달라 놀라지 않도록 */}
        <span style={{ flex: 1, fontSize: 12, color: "var(--color-text-muted)" }}>
          {startDate && (half ? "차감 0.5일" : `차감 ${countWorkdays(startDate, endDate || startDate)}일 · 주말과 공휴일은 빠집니다`)}
        </span>
        {error && <span style={{ fontSize: 13, color: "var(--color-danger)" }}>{error}</span>}
        <button type="submit" disabled={!startDate || !reason.trim() || submitting} style={{ ...smallButton, padding: "8px 18px", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", border: "none", opacity: !startDate || !reason.trim() || submitting ? 0.6 : 1 }}>
          {submitting ? <LogoLoader inline label="신청 중" /> : "신청"}
        </button>
      </div>
    </form>
  );
}

const labelStyle: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "var(--color-text-muted)" };
const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "8px 10px",
  fontSize: 13,
  borderRadius: 8,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-bg)",
  color: "var(--color-text)",
};
