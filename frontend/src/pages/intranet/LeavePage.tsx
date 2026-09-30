import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import { useHolidays } from "../../api/holidays";
import { DatePicker } from "../../components/DatePicker";
import {
  LEAVE_TYPE_LABEL,
  cancelLeave,
  fetchLeaveBalance,
  fetchMyLeaves,
  formatLeaveDays,
  formatLeaveRange,
  isHalfDay,
  leaveDaysByYear,
  requestLeave,
  type LeaveBalance,
  type LeaveRequest,
  type LeaveType,
} from "../../api/leaves";
import type { PageResponse } from "../../api/types";
import { ErrorRetry } from "../../components/ErrorRetry";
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
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [list, setList] = useState<PageResponse<LeaveRequest> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { page, goToPage } = usePageParam();

  // 잔여와 목록은 따로 읽는다. 잔여를 못 불러와도 신청 폼과 목록은 쓸 수 있게 (신청 가능 여부는 서버가 다시 본다)
  const reload = useCallback(() => {
    return Promise.all([
      fetchLeaveBalance()
        .then((b) => {
          setBalance(b);
          setBalanceError(null);
        })
        .catch((err) => setBalanceError(errorMessage(err, "연차 잔여를 불러오지 못했습니다."))),
      fetchMyLeaves(page)
        .then((l) => {
          setList(l);
          setError(null);
        })
        .catch((err) => setError(errorMessage(err, "휴가 신청 목록을 불러오지 못했습니다."))),
    ]);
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
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 48px" }}>
        {error && list !== null && <p style={{ margin: "0 0 12px", color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}

        {balance === null && !balanceError ? (
          <LogoLoader />
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.4fr)", gap: 20, alignItems: "stretch" }} className="leave-top">
            {balance ? (
              <BalanceCard balance={balance} />
            ) : (
              <div style={{ ...panelCardStyle, display: "flex", alignItems: "center" }}>
                <ErrorRetry message={balanceError ?? "연차 잔여를 불러오지 못했습니다."} onRetry={() => void reload()} style={{ margin: 0 }} />
              </div>
            )}
            <RequestForm balance={balance} onDone={reload} />
          </div>
        )}

        <div style={{ ...panelCardStyle, marginTop: 20, padding: 0, overflow: "hidden" }}>
          <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--color-border)" }}>
            <h2 style={{ margin: 0, fontSize: 17, color: "var(--color-text)" }}>내 신청</h2>
          </div>
          {list === null ? (
            error ? (
              <ErrorRetry message={error} onRetry={() => void reload()} style={{ margin: 0, padding: 20 }} />
            ) : (
              <LogoLoader size={28} style={{ padding: "28px 0" }} />
            )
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
    ["승인 대기", `${balance.pendingCount}건`, "var(--color-success)"],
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

// 이 해의 잔여는 위 카드의 것을 쓰고, 다른 해(연말을 걸친 휴가·내년 날짜)는 따로 받아 둔다.
// 받아 둔 값은 그때의 잔여(balance)에 묶어, 신청·취소로 잔여를 다시 읽으면 다른 해 것도 다시 받는다
function useYearBalances(balance: LeaveBalance | null, years: number[], enabled: boolean) {
  const [other, setOther] = useState<{ base: LeaveBalance | null; byYear: Record<number, LeaveBalance> }>({ base: null, byYear: {} });
  const yearsKey = years.join(",");
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    for (const year of yearsKey.split(",").filter(Boolean).map(Number)) {
      if (year === balance?.year) continue;
      fetchLeaveBalance(year)
        .then((b) => {
          if (!active) return;
          setOther((prev) => ({ base: balance, byYear: { ...(prev.base === balance ? prev.byYear : {}), [year]: b } }));
        })
        .catch(() => {
          // 다른 해 잔여를 못 받으면 비교만 건너뛴다 (서버가 신청 때 다시 본다)
        });
    }
    return () => {
      active = false;
    };
  }, [yearsKey, enabled, balance]);
  return (year: number): LeaveBalance | undefined => (year === balance?.year ? balance : other.base === balance ? other.byYear[year] : undefined);
}

function RequestForm({ balance, onDone }: { balance: LeaveBalance | null; onDone: () => Promise<unknown> }) {
  const [type, setType] = useState<LeaveType>("ANNUAL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const half = isHalfDay(type);
  // 고른 날짜가 속한 해의 공휴일을 받아 둔다 (차감 일수 미리보기가 서버와 같은 기준이 되도록)
  useHolidays([new Date().getFullYear(), ...[startDate, endDate].filter(Boolean).map((d) => Number(d.slice(0, 4)))]);
  // 차감 미리보기: 서버와 같은 기준으로 해마다 나눠 세고, 그 해 잔여와 비교한다
  const byYear = startDate ? leaveDaysByYear(type, startDate, half ? startDate : endDate || startDate) : new Map<number, number>();
  const total = [...byYear.values()].reduce((sum, d) => sum + d, 0);
  const consumesAnnual = type !== "SICK";
  const balanceOf = useYearBalances(balance, [...byYear.keys()], consumesAnnual);
  const noWorkday = !!startDate && total === 0;
  const shortages = consumesAnnual
    ? [...byYear.entries()].flatMap(([year, days]) => {
        const b = balanceOf(year);
        return b && b.remaining < days ? [`${year}년 남은 연차(${formatLeaveDays(b.remaining)})보다 많습니다.`] : [];
      })
    : [];
  const blocked = !startDate || !reason.trim() || submitting || noWorkday;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (blocked) return;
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
        {/* 서버와 같은 기준(주말·공휴일 제외, 해마다 나눠 차감)으로 미리 보여준다. 신청 뒤 숫자가 달라 놀라지 않도록 */}
        <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, fontSize: 12, color: "var(--color-text-muted)" }} aria-live="polite">
          {startDate && <span style={noWorkday ? warningText : undefined}>{previewText(type, byYear, total)}</span>}
          {shortages.map((line) => (
            <span key={line} style={warningText}>
              {line}
            </span>
          ))}
        </span>
        {error && <span style={{ fontSize: 13, color: "var(--color-danger)" }}>{error}</span>}
        <button type="submit" disabled={blocked} style={{ ...smallButton, padding: "8px 18px", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", border: "none", opacity: blocked ? 0.6 : 1 }}>
          {submitting ? <LogoLoader inline label="신청 중" /> : "신청"}
        </button>
      </div>
    </form>
  );
}

// "차감 4일 (2026년 2일 · 2027년 2일) · 주말과 공휴일은 빠집니다" / "병가 2일 · 연차에서 빠지지 않습니다"
function previewText(type: LeaveType, byYear: Map<number, number>, total: number): string {
  if (total === 0) return isHalfDay(type) ? "주말·공휴일에는 반차를 신청할 수 없습니다." : "평일이 하루도 없는 기간입니다.";
  if (type === "SICK") return `병가 ${formatLeaveDays(total)} · 연차에서 빠지지 않습니다`;
  const split = byYear.size > 1 ? ` (${[...byYear.entries()].map(([year, days]) => `${year}년 ${formatLeaveDays(days)}`).join(" · ")})` : "";
  return `차감 ${formatLeaveDays(total)}${split}${isHalfDay(type) ? "" : " · 주말과 공휴일은 빠집니다"}`;
}

const warningText: CSSProperties = { color: "var(--color-warning)", fontWeight: 600 };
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
