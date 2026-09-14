import { useCallback, useEffect, useState, type CSSProperties } from "react";
import {
  ATTENDANCE_STATUS_LABEL,
  clockIn,
  clockOut,
  fetchMonthlyAttendance,
  fetchTodayAttendance,
  formatClock,
  formatMinutes,
  monthKey,
  type AttendanceRecord,
  type AttendanceStatus,
  type MonthlyAttendance,
  type TodayAttendance,
} from "../../api/attendance";
import { ApiError } from "../../api/client";
import { LEAVE_TYPE_LABEL, type LeaveType } from "../../api/leaves";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { Pagination } from "../../components/Pagination";
import { panelCardStyle } from "../../styles/shared";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
// 월별 표는 한 페이지에 11일씩 (한 달이 최대 3페이지)
const ROWS_PER_PAGE = 11;

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

// 근태 1단계: 오늘 출근/퇴근 버튼 + 이번 달 기록 표. 판정(지각·조퇴)은 서버가 한다.
export function AttendancePage() {
  const [today, setToday] = useState<TodayAttendance | null>(null);
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [monthly, setMonthly] = useState<MonthlyAttendance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = monthKey(month);

  const loadToday = useCallback(() => {
    return fetchTodayAttendance()
      .then((t) => {
        setToday(t);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err, "오늘 근태를 불러오지 못했습니다.")));
  }, []);

  const loadMonth = useCallback(() => {
    let cancelled = false;
    fetchMonthlyAttendance(key)
      .then((m) => {
        if (!cancelled) setMonthly(m);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "근태 기록을 불러오지 못했습니다."));
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  useEffect(() => {
    void loadToday();
  }, [loadToday]);
  useEffect(() => loadMonth(), [loadMonth]);

  async function punch(kind: "in" | "out") {
    if (busy) return;
    setBusy(true);
    try {
      if (kind === "in") await clockIn();
      else await clockOut();
      await loadToday();
      // 오늘이 든 달을 보고 있으면 표도 새로 읽는다
      if (today && monthKey(new Date(today.date)) === key) loadMonth();
    } catch (err) {
      setError(errorMessage(err, kind === "in" ? "출근을 기록하지 못했습니다." : "퇴근을 기록하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  }

  function moveMonth(delta: number) {
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
  }
  function goThisMonth() {
    const now = new Date();
    setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
  }

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 960, margin: "0 auto", padding: "32px 24px 48px" }}>
        <h1 style={{ margin: "0 0 16px", fontSize: 22, color: "var(--color-text)" }}>근태</h1>
        {error && <p style={{ margin: "0 0 12px", color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}

        {today === null && !error ? <LogoLoader /> : today && <TodayCard key={today.now} today={today} busy={busy} onPunch={punch} />}

        <div style={{ ...panelCardStyle, marginTop: 20, padding: 0, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "16px 20px", borderBottom: "1px solid var(--color-border)", flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: 17, color: "var(--color-text)" }}>
              {month.getFullYear()}년 {month.getMonth() + 1}월 기록
            </h2>
            <div style={{ display: "flex", gap: 6 }}>
              <button type="button" onClick={() => moveMonth(-1)} style={navButtonStyle} aria-label="이전 달">‹</button>
              <button type="button" onClick={goThisMonth} style={navButtonStyle}>이번 달</button>
              <button type="button" onClick={() => moveMonth(1)} style={navButtonStyle} aria-label="다음 달">›</button>
            </div>
          </div>
          {/* 보고 있는 달의 응답이 아직 없으면(달을 막 옮겼을 때 포함) 로딩 */}
          {monthly === null || monthly.month !== key ? (
            <LogoLoader size={28} style={{ padding: "28px 0" }} />
          ) : (
            <>
              <SummaryRow monthly={monthly} />
              {/* key 로 달이 바뀌면 페이지를 처음부터 다시 잡는다 */}
              <RecordsTable key={key} month={month} monthly={monthly} todayDate={today?.date ?? null} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// 오늘 카드: 날짜·근무시간, 현재 상태, 출근/퇴근 버튼
function TodayCard({ today, busy, onPunch }: { today: TodayAttendance; busy: boolean; onPunch: (kind: "in" | "out") => void }) {
  const record = today.record;
  const date = new Date(today.date);
  // 근무 중 경과: 서버 시각 기준(응답의 now − 출근)에서 시작해 1분마다 1씩 더한다 (클라이언트 시계가 어긋나도 서버 기준 유지).
  // 새 응답이 오면 부모가 key 로 다시 마운트하므로 ticks 는 0 부터 다시 센다
  const [ticks, setTicks] = useState(0);
  // 퇴근은 실수로 누르기 쉬워 한 번 더 확인한다 (버튼 자리가 확인 상자로 바뀐다)
  const [confirmingOut, setConfirmingOut] = useState(false);
  const working = !!record && !record.clockOut;
  useEffect(() => {
    if (!working) return;
    const timer = window.setInterval(() => setTicks((t) => t + 1), 60_000);
    return () => window.clearInterval(timer);
  }, [working]);
  const elapsedMinutes = elapsedOf(today) + ticks;
  // 지금 퇴근하면 조퇴로 잡히는지 (평일이고 서버 시각 기준 현재가 근무 종료 전)
  const nowClock = new Date(new Date(today.now).getTime() + ticks * 60_000);
  const earlyLeaveIfNow = today.workday && `${String(nowClock.getHours()).padStart(2, "0")}:${String(nowClock.getMinutes()).padStart(2, "0")}` < today.workEnd;

  const phase = !record ? "before" : record.clockOut ? "done" : "working";
  const statusText =
    phase === "before" ? (today.workday ? "출근 전" : "주말") : phase === "working" ? `근무 중 · ${formatMinutes(elapsedMinutes)}` : `퇴근 완료 · ${formatMinutes(record!.workedMinutes ?? 0)} 근무`;

  return (
    <div style={{ ...panelCardStyle, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20, flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
        <span style={{ fontSize: 14, color: "var(--color-text-muted)" }}>
          {date.getFullYear()}년 {date.getMonth() + 1}월 {date.getDate()}일 ({WEEKDAYS[date.getDay()]}) · 근무시간 {today.workStart}~{today.workEnd}
          {today.lateAllowanceMinutes > 0 && ` · 지각 허용 ${today.lateAllowanceMinutes}분`}
        </span>
        <strong style={{ fontSize: 22, color: "var(--color-text)" }} aria-live="polite">
          {statusText}
        </strong>
        <span style={{ display: "flex", gap: 14, fontSize: 14, color: "var(--color-text)", flexWrap: "wrap" }}>
          <span>출근 {record ? formatClock(record.clockIn) : "--:--"}</span>
          <span>퇴근 {record?.clockOut ? formatClock(record.clockOut) : "--:--"}</span>
          {record && <StatusBadge status={record.status} />}
        </span>
      </div>
      {phase === "before" && (
        <button type="button" onClick={() => onPunch("in")} disabled={busy} style={punchButtonStyle("var(--color-primary)")}>
          출근
        </button>
      )}
      {phase === "working" && !confirmingOut && (
        <button type="button" onClick={() => setConfirmingOut(true)} disabled={busy} style={punchButtonStyle("var(--color-danger)")}>
          퇴근
        </button>
      )}
      {phase === "working" && confirmingOut && (
        <div role="group" aria-label="퇴근 확인" style={{ display: "flex", flexDirection: "column", gap: 8, padding: "12px 14px", borderRadius: 12, border: "1px solid var(--color-danger)", backgroundColor: "color-mix(in srgb, var(--color-danger) 6%, transparent)" }}>
          <strong style={{ fontSize: 14, color: "var(--color-text)" }}>지금 퇴근할까요?</strong>
          {earlyLeaveIfNow && <span style={{ fontSize: 12, color: "var(--color-danger)" }}>{today.workEnd} 전이라 조퇴로 기록됩니다.</span>}
          <span style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" onClick={() => setConfirmingOut(false)} disabled={busy} style={navButtonStyle}>
              취소
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmingOut(false);
                onPunch("out");
              }}
              disabled={busy}
              style={{ ...navButtonStyle, border: "none", backgroundColor: "var(--color-danger)", color: "var(--color-primary-text)" }}
            >
              퇴근 확인
            </button>
          </span>
        </div>
      )}
      {phase === "done" && (
        <span style={{ ...punchButtonStyle("var(--color-button-bg)"), color: "var(--color-text-muted)", cursor: "default" }} aria-label="오늘 퇴근 완료">
          퇴근 완료
        </span>
      )}
    </div>
  );
}

function elapsedOf(today: TodayAttendance): number {
  if (!today.record || today.record.clockOut) return 0;
  return Math.max(0, Math.floor((new Date(today.now).getTime() - new Date(today.record.clockIn).getTime()) / 60_000));
}

function SummaryRow({ monthly }: { monthly: MonthlyAttendance }) {
  const s = monthly.summary;
  const items: [string, string][] = [
    ["출근", `${s.workedDays}일`],
    ["지각", `${s.lateDays}회`],
    ["조퇴", `${s.earlyLeaveDays}회`],
    ["총 근무", formatMinutes(s.totalWorkedMinutes)],
  ];
  return (
    <dl style={{ display: "flex", gap: 24, margin: 0, padding: "14px 20px", borderBottom: "1px solid var(--color-border)", flexWrap: "wrap" }}>
      {items.map(([label, value]) => (
        <div key={label} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <dt style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{label}</dt>
          <dd style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "var(--color-text)" }}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// 그 달의 날짜를 모두 줄로 놓고 기록을 채운다. 오늘 이후는 비워 두고, 지난 평일에 기록이 없으면 "기록 없음".
// 11일씩 페이지로 나누고, 이번 달이면 오늘이 든 페이지를 먼저 보여준다.
function RecordsTable({ month, monthly, todayDate }: { month: Date; monthly: MonthlyAttendance; todayDate: string | null }) {
  const byDate = new Map(monthly.records.map((r) => [r.workDate, r]));
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const leaveOf = (iso: string): LeaveType | null => monthly.leaves.find((l) => l.startDate <= iso && iso <= l.endDate)?.type ?? null;
  const rows = Array.from({ length: days }, (_, i) => {
    const d = new Date(month.getFullYear(), month.getMonth(), i + 1);
    const iso = `${monthKey(d)}-${String(d.getDate()).padStart(2, "0")}`;
    // 승인된 휴가 날은 미래여도 보여준다
    const leave = leaveOf(iso);
    return { iso, d, record: byDate.get(iso) ?? null, leave, future: todayDate !== null && iso > todayDate && leave === null, isToday: iso === todayDate };
  }).filter((r) => !r.future);
  const totalPages = Math.max(1, Math.ceil(rows.length / ROWS_PER_PAGE));
  const [page, setPage] = useState(() => {
    const todayIndex = rows.findIndex((r) => r.isToday);
    return todayIndex >= 0 ? Math.floor(todayIndex / ROWS_PER_PAGE) : 0;
  });
  if (rows.length === 0) {
    return <p style={{ margin: 0, padding: 28, textAlign: "center", fontSize: 14, color: "var(--color-text-muted)" }}>아직 오지 않은 달입니다.</p>;
  }
  const current = Math.min(page, totalPages - 1);
  const visible = rows.slice(current * ROWS_PER_PAGE, (current + 1) * ROWS_PER_PAGE);
  return (
    <div style={{ overflowX: "auto", paddingBottom: totalPages > 1 ? 16 : 0 }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <thead>
          <tr style={{ color: "var(--color-text-muted)", fontSize: 12 }}>
            {["날짜", "출근", "퇴근", "근무시간", "상태"].map((h) => (
              <th key={h} scope="col" style={{ textAlign: "left", fontWeight: 600, padding: "10px 20px", borderBottom: "1px solid var(--color-border)" }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map(({ iso, d, record, leave, isToday }) => {
              const weekend = d.getDay() === 0 || d.getDay() === 6;
              return (
                <tr key={iso} style={{ backgroundColor: isToday ? "color-mix(in srgb, var(--color-primary) 6%, transparent)" : undefined, color: weekend && !record ? "var(--color-text-muted)" : "var(--color-text)" }}>
                  <td style={cellStyle}>
                    {d.getMonth() + 1}/{d.getDate()} ({WEEKDAYS[d.getDay()]})
                  </td>
                  <td style={cellStyle}>{record ? formatClock(record.clockIn) : "-"}</td>
                  <td style={cellStyle}>{record?.clockOut ? formatClock(record.clockOut) : "-"}</td>
                  <td style={cellStyle}>{record?.workedMinutes != null ? formatMinutes(record.workedMinutes) : record ? "근무 중" : "-"}</td>
                  <td style={cellStyle}>
                    {record ? <StatusBadge status={record.status} /> : leave ? <LeaveBadge type={leave} /> : weekend ? "주말" : isToday ? "출근 전" : <span style={{ color: "var(--color-text-muted)" }}>기록 없음</span>}
                  </td>
                </tr>
              );
          })}
        </tbody>
      </table>
      <Pagination page={current} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}

const STATUS_COLOR: Record<AttendanceStatus, string> = {
  NORMAL: "#16a34a",
  LATE: "#d97706",
  EARLY_LEAVE: "#d97706",
  LATE_EARLY_LEAVE: "#dc2626",
};

// 승인된 휴가 날 (연차·반차·병가): 파란 배지
function LeaveBadge({ type }: { type: LeaveType }) {
  return (
    <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 999, fontSize: 12, fontWeight: 600, color: "var(--color-primary)", border: "1px solid var(--color-primary)", backgroundColor: "color-mix(in srgb, var(--color-primary) 10%, transparent)" }}>
      {LEAVE_TYPE_LABEL[type]}
    </span>
  );
}

function StatusBadge({ status }: { status: AttendanceStatus }) {
  const color = STATUS_COLOR[status];
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        color,
        border: `1px solid ${color}`,
        backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)`,
      }}
    >
      {ATTENDANCE_STATUS_LABEL[status]}
    </span>
  );
}

// 뒤에서 참조하므로 타입만 다시 쓴다
export type { AttendanceRecord };

const cellStyle: CSSProperties = { padding: "10px 20px", borderBottom: "1px solid var(--color-border)", whiteSpace: "nowrap" };

const navButtonStyle: CSSProperties = {
  padding: "6px 12px",
  fontSize: 13,
  fontWeight: 600,
  borderRadius: 6,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-text)",
  cursor: "pointer",
};

function punchButtonStyle(background: string): CSSProperties {
  return {
    minWidth: 132,
    padding: "16px 28px",
    fontSize: 18,
    fontWeight: 700,
    borderRadius: 12,
    border: "none",
    backgroundColor: background,
    color: "var(--color-primary-text)",
    cursor: "pointer",
  };
}
