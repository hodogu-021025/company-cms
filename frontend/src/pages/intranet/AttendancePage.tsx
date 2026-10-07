import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  clockIn,
  clockOut,
  fetchMonthlyAttendance,
  fetchMyCorrections,
  formatClock,
  formatMinutes,
  monthKey,
  OVERTIME_COLOR,
  workedMinutesSoFar,
  type AttendanceCorrection,
  type AttendanceRecord,
  type MonthlyAttendance,
  type TodayAttendance,
} from "../../api/attendance";
import { ApiError } from "../../api/client";
import { useLocation, useNavigate } from "react-router-dom";
import { endOvertime, startOvertime } from "../../api/attendance";
import { holidayName, useHolidays } from "../../api/holidays";
import { loadTodayAttendance } from "../../components/intranet/attendanceCache";
import { onAttendanceChanged } from "../../lib/intranetStream";
import { onNotificationsChanged } from "../../api/notifications";
import { useStreamConnected } from "../../lib/useIntranetStream";
import { Header } from "../../components/Header";
import { ErrorRetry } from "../../components/ErrorRetry";
import { LogoLoader } from "../../components/LogoLoader";
import { panelCardStyle } from "../../styles/shared";
import type { PageResponse } from "../../api/types";
import { CorrectionForm, MyCorrections } from "./AttendanceCorrections";
import { RecordsTable } from "../../components/intranet/AttendanceRecordsTable";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

// 카드에서 누를 수 있는 동작. 초과 근무는 18:00 자동 퇴근 뒤에 따로 시작하고 끝낸다
type PunchKind = "in" | "out" | "overtime-start" | "overtime-end";
const PUNCH_ERROR: Record<PunchKind, string> = {
  in: "출근을 기록하지 못했습니다.",
  out: "퇴근을 기록하지 못했습니다.",
  "overtime-start": "초과 근무를 시작하지 못했습니다.",
  "overtime-end": "초과 근무를 끝내지 못했습니다.",
};

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

// 버튼을 눌러 다시 읽은 직후 같은 변경의 서버 신호가 도착하기까지 넉넉히 잡은 시간
const SIGNAL_ECHO_MS = 3000;

// 서버 신호로 바뀔 수 있는 기록이 든 달: 오늘과 어제(자정을 넘긴 근무·초과 근무)
function monthsWithRecentRecords(now: Date = new Date()): string[] {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return [monthKey(now), monthKey(yesterday)];
}

// 근태 1단계: 오늘 출근/퇴근 버튼 + 이번 달 기록 표. 판정(지각·조퇴)은 서버가 한다.
export function AttendancePage() {
  const [today, setToday] = useState<TodayAttendance | null>(null);
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  // 표에 공휴일을 함께 보여준다 (지각·결근 판정도 서버에서 공휴일을 빼고 한다)
  useHolidays([month.getFullYear()]);
  const [monthly, setMonthly] = useState<MonthlyAttendance | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 오늘 카드·월 기록을 못 읽었을 때 (다시 시도 버튼을 붙인다. 버튼 오류와 따로 둔다)
  const [todayError, setTodayError] = useState<string | null>(null);
  const [monthError, setMonthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = monthKey(month);

  const loadToday = useCallback(() => {
    return loadTodayAttendance()
      .then((t) => {
        setToday(t);
        setTodayError(null);
      })
      .catch((err) => setTodayError(errorMessage(err, "오늘 근태를 불러오지 못했습니다.")));
  }, []);

  const loadMonth = useCallback(() => {
    let cancelled = false;
    setMonthError(null);
    fetchMonthlyAttendance(key)
      .then((m) => {
        if (!cancelled) setMonthly(m);
      })
      .catch((err) => {
        // 예전에는 위에 오류만 뜨고 표는 로딩 표시가 끝없이 돌았다
        if (!cancelled) setMonthError(errorMessage(err, "근태 기록을 불러오지 못했습니다."));
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  useEffect(() => {
    void loadToday();
  }, [loadToday]);
  useEffect(() => loadMonth(), [loadMonth]);
  // 근태 정정: 요청 양식을 연 날짜와 내 요청 목록
  const [correcting, setCorrecting] = useState<{ date: string; record: AttendanceRecord | null; isToday: boolean } | null>(null);
  const [corrections, setCorrections] = useState<PageResponse<AttendanceCorrection> | null>(null);
  const [correctionPage, setCorrectionPage] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  // 알림(자정 초과 근무 자동 종료)을 누르면 ?correct=YYYY-MM-DD 로 들어온다: 그 달로 옮기고 그 날의 정정 요청 양식을 연다
  const location = useLocation();
  const navigate = useNavigate();
  const [correctTarget, setCorrectTarget] = useState<string | null>(null);
  useEffect(() => {
    const target = new URLSearchParams(location.search).get("correct");
    if (!target || !/^\d{4}-\d{2}-\d{2}$/.test(target)) return;
    const [y, m] = target.split("-").map(Number);
    setMonth(new Date(y, m - 1, 1));
    setCorrectTarget(target);
    // 새로고침·뒤로 가기로 양식이 다시 열리지 않게 주소에서 뺀다
    navigate(location.pathname, { replace: true });
  }, [location.search, location.pathname, navigate]);
  useEffect(() => {
    if (!correctTarget || !monthly || monthly.month !== correctTarget.slice(0, 7)) return;
    setCorrecting({ date: correctTarget, record: monthly.records.find((r) => r.workDate === correctTarget) ?? null, isToday: correctTarget === today?.date });
    setNotice(null);
    setCorrectTarget(null);
  }, [correctTarget, monthly, today]);

  const loadCorrections = useCallback(() => {
    fetchMyCorrections(correctionPage)
      .then(setCorrections)
      .catch(() => setCorrections(null));
  }, [correctionPage]);
  useEffect(() => loadCorrections(), [loadCorrections]);
  // 요청을 보내거나 팀장이 결정하면 알림 신호가 온다: 요청 목록을 다시 읽는다
  useEffect(() => onNotificationsChanged(loadCorrections), [loadCorrections]);
  // 새로 승인된 요청이 보이면 그 날 기록이 바뀌었으므로 보고 있는 달을 다시 읽는다 (처음 읽을 때는 제외)
  const approvedIdsRef = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (!corrections) return;
    const approved = new Set(corrections.content.filter((c) => c.status === "APPROVED").map((c) => c.id));
    const before = approvedIdsRef.current;
    approvedIdsRef.current = approved;
    if (before && [...approved].some((id) => !before.has(id))) loadMonth();
  }, [corrections, loadMonth]);
  // 이 화면에서 버튼을 눌러 방금 다시 읽은 시각. 곧 같은 변경의 서버 신호가 오므로 그때는 또 읽지 않는다
  const punchReloadedAtRef = useRef(0);
  // 서버에서 근태 기록이 바뀌면 다시 읽는다: 18:00 자동 퇴근, 자정 초과 근무 종료, 다른 탭·휴대폰에서 누른 출퇴근과 초과 근무
  useEffect(
    () =>
      onAttendanceChanged(() => {
        if (Date.now() - punchReloadedAtRef.current < SIGNAL_ECHO_MS) return;
        void loadToday();
        // 바뀌는 기록은 오늘이나 어제(자정을 넘긴 근무·초과 근무) 것이라, 그 날이 든 달을 볼 때만 월별 표를 다시 읽는다
        if (monthsWithRecentRecords().includes(key)) loadMonth();
      }),
    [loadToday, loadMonth, key],
  );

  // 근무 종료 시각이 지나 자동 퇴근을 반영하려고 다시 읽는 것은 기록마다 한 번만 한다.
  // 카드는 응답마다 새로 마운트되므로(key) 카드 안에서 막으면, 서버가 그 기록을 닫지 않았을 때
  // (18시 뒤 출근, 18시에 서버가 꺼져 있었음 등) 읽기 → 새 카드 → 또 읽기가 끝없이 돌고, 퇴근 확인 상자도 그때마다 닫힌다
  const staleReloadedRef = useRef<number | null>(null);
  // 실시간 연결이 살아 있으면 서버가 자동 퇴근 순간에 신호를 보내므로, 시각을 짐작해 다시 읽지 않는다.
  // 연결이 끊겼을 때만 이 대비책을 쓴다
  const streamConnected = useStreamConnected();
  const streamConnectedRef = useRef(streamConnected);
  streamConnectedRef.current = streamConnected;
  const reloadAfterWorkEnd = useCallback(
    (recordId: number) => {
      if (streamConnectedRef.current) return;
      if (staleReloadedRef.current === recordId) return;
      staleReloadedRef.current = recordId;
      void loadToday();
    },
    [loadToday],
  );

  async function punch(kind: PunchKind) {
    if (busy) return;
    setBusy(true);
    try {
      if (kind === "in") await clockIn();
      else if (kind === "out") await clockOut();
      else if (kind === "overtime-start") await startOvertime();
      else await endOvertime();
      await loadToday();
      // 오늘이 든 달을 보고 있으면 표도 새로 읽는다
      if (today && monthKey(new Date(today.date)) === key) loadMonth();
      punchReloadedAtRef.current = Date.now();
    } catch (err) {
      setError(errorMessage(err, PUNCH_ERROR[kind]));
    } finally {
      setBusy(false);
    }
  }

  function moveMonth(delta: number) {
    setCorrecting(null);
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
  }
  function goThisMonth() {
    const now = new Date();
    setCorrecting(null);
    setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
  }

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 48px" }}>
        {error && <p style={{ margin: "0 0 12px", color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}
        {notice && <p role="status" style={{ margin: "0 0 12px", color: "var(--color-primary)", fontSize: 14 }}>{notice}</p>}

        {today === null ? (
          todayError ? <ErrorRetry message={todayError} onRetry={() => void loadToday()} /> : <LogoLoader />
        ) : (
          <TodayCard key={today.now} today={today} busy={busy} onPunch={punch} onStale={reloadAfterWorkEnd} />
        )}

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
          {monthError ? (
            <ErrorRetry message={monthError} onRetry={() => loadMonth()} style={{ margin: 0, padding: "20px" }} />
          ) : monthly === null || monthly.month !== key ? (
            <LogoLoader size={28} style={{ padding: "28px 0" }} />
          ) : (
            <>
              <SummaryRow monthly={monthly} />
              {correcting && (
                <CorrectionForm
                  key={correcting.date}
                  date={correcting.date}
                  record={correcting.record}
                  isToday={correcting.isToday}
                  onCancel={() => setCorrecting(null)}
                  onDone={() => {
                    setCorrecting(null);
                    setNotice("정정 요청을 보냈습니다.");
                    loadCorrections();
                    // 표의 "정정 대기 중" 표시는 월 기록에 실려 오므로 다시 읽는다
                    loadMonth();
                  }}
                />
              )}
              {/* key 로 달이 바뀌면 페이지를 처음부터 다시 잡는다 */}
              <RecordsTable
                key={key}
                month={month}
                monthly={monthly}
                todayDate={today?.date ?? null}
                correction={{
                  // 그 달의 대기 중 날짜는 서버가 월 기록에 함께 준다 (내 요청 목록의 첫 쪽에 없는 요청도 빠지지 않게)
                  pendingDates: new Set([
                    ...(monthly.pendingCorrectionDates ?? []),
                    ...(corrections?.content ?? []).filter((c) => c.status === "PENDING").map((c) => c.workDate),
                  ]),
                  onRequest: (date, record, isToday) => {
                    setNotice(null);
                    setCorrecting({ date, record, isToday });
                  },
                }}
              />
            </>
          )}
        </div>

        <MyCorrections
          data={corrections}
          onPage={setCorrectionPage}
          onChanged={() => {
            loadCorrections();
            // 요청을 취소하면 표의 "정정 대기 중"도 빠지도록
            loadMonth();
          }}
        />
      </div>
    </div>
  );
}

// 오늘 카드: 날짜·근무시간, 현재 상태, 출근/퇴근 버튼
function TodayCard({
  today,
  busy,
  onPunch,
  onStale,
}: {
  today: TodayAttendance;
  busy: boolean;
  onPunch: (kind: PunchKind) => void;
  // 18:00 자동 퇴근처럼 서버 쪽에서 상태가 바뀌었을 때 다시 읽게 한다 (부모가 기록마다 한 번만 읽는다)
  onStale: (recordId: number) => void;
}) {
  const record = today.record;
  const date = new Date(today.date);
  // 근무 중 경과: 서버 시각 기준(응답의 now − 출근)에서 시작해 1분마다 1씩 더한다 (클라이언트 시계가 어긋나도 서버 기준 유지).
  // 새 응답이 오면 부모가 key 로 다시 마운트하므로 ticks 는 0 부터 다시 센다
  const [ticks, setTicks] = useState(0);
  // 퇴근은 실수로 누르기 쉬워 한 번 더 확인한다 (버튼 자리가 확인 상자로 바뀐다)
  const [confirmingOut, setConfirmingOut] = useState(false);
  const working = !!record && !record.clockOut;
  // 초과 근무는 퇴근 뒤에 버튼으로 시작한다 (18:00 자동 퇴근 뒤 더 일하는 경우)
  const overtimeRunning = !!record?.overtimeStart && !record.overtimeEnd;
  // 출근 전·초과 근무 대기(퇴근 뒤 아직 초과 근무 전)에도 시계를 돌린다:
  // 점심시간이 시작·끝나거나 근무 종료가 지나면 버튼이 바뀌어야 한다
  const waitingOvertime = !!record?.clockOut && !record.overtimeStart;
  const ticking = working || overtimeRunning || !record || waitingOvertime;
  useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => setTicks((t) => t + 1), 60_000);
    return () => window.clearInterval(timer);
  }, [ticking]);
  // 지금 퇴근하면 조퇴로 잡히는지 (평일이고 서버 시각 기준 현재가 근무 종료 전)
  const nowClock = new Date(new Date(today.now).getTime() + ticks * 60_000);
  // 지금까지 일한 시간 (근무 중일 때 상태 문구 앞에 붙는다). 점심시간(12:00~13:00)은 뺀다
  const elapsedMinutes =
    record && !record.clockOut ? workedMinutesSoFar(record, today.lunchStart, today.lunchEnd, nowClock.getTime()) : 0;
  const nowHhmm = `${String(nowClock.getHours()).padStart(2, "0")}:${String(nowClock.getMinutes()).padStart(2, "0")}`;
  const earlyLeaveIfNow = today.workday && nowHhmm < today.workEnd;
  // 근무일 근무 종료 뒤에는 출근을 받지 않는다(서버도 거절). 출근 없이 초과 근무로 바로 시작한다. 주말·공휴일은 제한 없음
  const afterWorkEnd = today.workday && nowHhmm >= today.workEnd;
  // 근무일 점심시간(12:00~13:00)에는 출근 버튼 자리에 회색 "점심시간"을 두고 누를 수 없게 한다
  const lunchTime = today.workday && nowHhmm >= today.lunchStart && nowHhmm < today.lunchEnd;
  // 근무일에는 18:00 전에 퇴근했어도 초과 근무를 시작할 수 없다
  const overtimeLocked = today.workday && !afterWorkEnd;
  // 출근 없이 초과 근무만 한 기록: 출근·퇴근 시각은 초과 근무 시작 시각과 같아 의미가 없으니 표시하지 않는다
  const overtimeOnly = record?.overtimeOnly === true;

  // 근무 종료 시각이 지나면 서버가 자동으로 퇴근 처리한다. 화면이 "근무 중"에 머무르지 않도록 그때 다시 읽는다.
  // 서버는 근무 종료 전에 출근한 기록만 닫으므로, 그 뒤에 출근한 기록(저녁 출근)은 다시 읽지 않는다
  const nowMs = nowClock.getTime();
  useEffect(() => {
    if (!working || !record) return;
    const workEndMs = new Date(`${record.workDate}T${today.workEnd}:00`).getTime();
    if (new Date(record.clockIn).getTime() > workEndMs) return;
    if (nowMs < workEndMs) return;
    onStale(record.id);
  }, [working, record, today.workEnd, nowMs, onStale]);

  const phase = !record ? "before" : overtimeRunning ? "overtime" : record.clockOut ? "done" : "working";
  // 상태를 색 하나로 잇는다: 출근 전은 회색, 근무 중은 파랑, 초과 근무는 주황, 퇴근 완료는 초록
  // 근무 중인데 오늘(근무일) 점심시간이면 상태를 '점심시간'으로 띄운다 (근무 시간은 13:00 까지 멈춰 있다)
  const onLunch = phase === "working" && lunchTime && record?.workDate === today.date;
  const phaseColor = onLunch
    ? "var(--color-text-muted)"
    : phase === "working"
      ? "var(--color-primary)"
      : phase === "overtime"
        ? OVERTIME_COLOR
        : phase === "done"
          ? "#16a34a"
          : "var(--color-text-muted)";
  // 막대는 근무 시간대(09:00~18:00)만 그린다. 초과 근무는 막대에 넣지 않고 상태 문구와 아래 월별 표로만 보여준다.
  // 분은 그 근무일 자정부터 세므로 자정을 넘겨도 이어진다
  const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
  // 자정을 넘겨 일하는 중이면 어제 기록이 아직 열려 있고, 서버가 그 기록을 그대로 내려준다
  const fromPreviousDay = record !== null && record.workDate !== today.date;
  const dayStartMs = record ? new Date(`${record.workDate}T00:00:00`).getTime() : 0;
  const minOf = (value: string | Date) => Math.round((new Date(value).getTime() - dayStartMs) / 60_000);
  const startMin = toMin(today.workStart);
  const workEndMin = toMin(today.workEnd);
  const span = Math.max(1, workEndMin - startMin);
  const pct = (min: number) => Math.min(100, Math.max(0, ((min - startMin) / span) * 100));
  // 근무 구간: 출근부터 퇴근(또는 지금)까지, 근무 종료 시각을 넘지 않는다
  const filled = !record || overtimeOnly
    ? null
    : fromPreviousDay
      ? { from: 0, to: pct(workEndMin) } // 근무일을 이미 다 지났다
      : {
          from: pct(minOf(record.clockIn)),
          to: Math.max(pct(minOf(record.clockIn)), pct(Math.min(workEndMin, minOf(record.clockOut ?? nowClock)))),
        };
  // 근무 구간은 끝났으면 초록, 일하는 중이면 파랑
  const workColor = record?.clockOut ? "#16a34a" : "var(--color-primary)";
  const statusText =
    phase === "before"
      ? !today.workday
        ? "주말"
        : afterWorkEnd
          ? "근무 시간 종료"
          : "출근 전"
      : onLunch
        ? "점심시간"
        : phase === "working"
        ? `${formatMinutes(elapsedMinutes)} 근무 중`
        : phase === "overtime"
          ? "초과 근무 중"
          : overtimeOnly
            ? `초과 근무 ${formatMinutes(record!.overtimeMinutes)}`
            : // 근무한 시간과 지각·조퇴 판정은 아래 월별 표의 오늘 줄에서 본다
              "퇴근 완료";

  return (
    <div
      aria-label="오늘 근태"
      style={{
        ...panelCardStyle,
        display: "flex",
        flexDirection: "column",
        gap: 16,
        padding: 20,
        borderRadius: 16,
      }}
    >
      {/* 윗줄: 상태와 버튼을 한 줄에 둔다 */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20, flexWrap: "wrap" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 240 }}>
          {/* 1) 날짜와 근무 규칙 */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 16, fontWeight: 700, color: "var(--color-text)" }}>
              {date.getMonth() + 1}월 {date.getDate()}일 ({WEEKDAYS[date.getDay()]})
            </span>
            {holidayName(today.date) && (
              <span style={{ padding: "2px 8px", borderRadius: 999, fontSize: 12, fontWeight: 600, color: "var(--color-danger)", backgroundColor: "color-mix(in srgb, var(--color-danger) 12%, transparent)" }}>
                {holidayName(today.date)}
              </span>
            )}
            {fromPreviousDay && record && (
              <span style={{ padding: "2px 8px", borderRadius: 999, fontSize: 12, fontWeight: 600, color: OVERTIME_COLOR, backgroundColor: `color-mix(in srgb, ${OVERTIME_COLOR} 14%, transparent)` }}>
                {Number(record.workDate.slice(5, 7))}월 {Number(record.workDate.slice(8, 10))}일 출근, 아직 퇴근 전
              </span>
            )}
          </div>

          {/* 2) 지금 상태 (점 색으로 한눈에) */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 999, backgroundColor: phaseColor, boxShadow: `0 0 0 4px color-mix(in srgb, ${phaseColor} 20%, transparent)` }} />
            {/* 1분마다 바뀌는 글이라 aria-live 는 붙이지 않는다 (낭독기가 매분 읽어 주지 않게) */}
            <strong style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.01em", color: "var(--color-text)" }}>{statusText}</strong>
            {onLunch && (
              <span style={{ fontSize: 14, color: "var(--color-text-muted)", fontVariantNumeric: "tabular-nums" }}>
                {formatMinutes(elapsedMinutes)} 근무 · {today.lunchEnd}부터 다시 셉니다
              </span>
            )}
          </div>
        </div>
        {phase === "before" && !afterWorkEnd && !lunchTime && (
          <button type="button" onClick={() => onPunch("in")} disabled={busy} style={punchButtonStyle("var(--color-primary)")}>
            출근
          </button>
        )}
        {phase === "before" && lunchTime && (
          <button
            type="button"
            disabled
            title={`점심시간(${today.lunchStart}~${today.lunchEnd})에는 출근할 수 없습니다. ${today.lunchEnd} 이후에 눌러주세요`}
            style={{ ...punchButtonStyle("var(--color-button-bg)"), color: "var(--color-text-muted)", cursor: "not-allowed" }}
          >
            점심시간
          </button>
        )}
        {phase === "before" && afterWorkEnd && (
          <button
            type="button"
            onClick={() => onPunch("overtime-start")}
            disabled={busy}
            title={`${today.workEnd} 이후에는 출근 대신 초과 근무로 기록합니다`}
            style={outlinePunchButtonStyle(OVERTIME_COLOR)}
          >
            초과 근무
          </button>
        )}
        {phase === "working" && !confirmingOut && (
          <button type="button" onClick={() => setConfirmingOut(true)} disabled={busy} style={outlinePunchButtonStyle("var(--color-danger)")}>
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
        {/* 18:00 이 되면 서버가 자동으로 퇴근 처리한다. 더 일하려면 여기서 초과 근무를 직접 시작한다 */}
        {/* 근무일에는 18:00 전에 일찍 퇴근했더라도 초과 근무는 18:00 부터 누를 수 있다 (서버도 거절한다) */}
        {phase === "done" && record !== null && record.overtimeStart === null && (
          <button
            type="button"
            onClick={() => onPunch("overtime-start")}
            disabled={busy || overtimeLocked}
            title={overtimeLocked ? `초과 근무는 ${today.workEnd}부터 시작할 수 있습니다` : undefined}
            style={
              overtimeLocked
                ? { ...outlinePunchButtonStyle("var(--color-border)"), color: "var(--color-text-muted)", cursor: "not-allowed" }
                : outlinePunchButtonStyle(OVERTIME_COLOR)
            }
          >
            초과 근무
          </button>
        )}
        {phase === "overtime" && (
          <button type="button" onClick={() => onPunch("overtime-end")} disabled={busy} style={outlinePunchButtonStyle(OVERTIME_COLOR)}>
            초과 근무 종료
          </button>
        )}
        {phase === "done" && record !== null && record.overtimeEnd !== null && (
          <span style={{ ...punchButtonStyle("var(--color-button-bg)"), color: "var(--color-text-muted)", cursor: "default" }} aria-label="오늘 퇴근 완료">
            퇴근 완료
          </span>
        )}
      </div>

        {/* 3) 근무 시간대에서 지금 어디쯤인지 */}
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {/* 막대 위에 이름과 시각을 두 줄로 적는다 (점심시간·출근·퇴근). 가까이 붙으면 서로 밀어내 겹치지 않게 한다 */}
          <BarLabels
            labels={[
              { key: "lunch", center: (pct(toMin(today.lunchStart)) + pct(toMin(today.lunchEnd))) / 2, name: "점심시간", time: `${today.lunchStart}~${today.lunchEnd}`, color: "var(--color-text-muted)", weight: 500 },
              ...(record && !overtimeOnly
                ? [{ key: "in", center: pct(minOf(record.clockIn)), name: "출근", time: formatClock(record.clockIn), color: "var(--color-primary)", weight: 700 }]
                : []),
              ...(record?.clockOut && !overtimeOnly
                ? [{ key: "out", center: pct(Math.min(workEndMin, minOf(record.clockOut))), name: "퇴근", time: formatClock(record.clockOut), color: "#16a34a", weight: 700 }]
                : []),
            ]}
          />
          <div aria-hidden="true" style={{ position: "relative", height: 10, borderRadius: 999, backgroundColor: "var(--color-button-bg)", overflow: "hidden" }}>
            {filled !== null && (
              <span style={{ position: "absolute", left: `${filled.from}%`, width: `${Math.max(1.5, filled.to - filled.from)}%`, top: 0, bottom: 0, borderRadius: 999, backgroundColor: workColor }} />
            )}
            {/* 점심시간은 근무에서 빠진다. 빗금으로 덮어 "세지 않는 구간"임을 드러낸다 */}
            <span
              style={{
                position: "absolute",
                left: `${pct(toMin(today.lunchStart))}%`,
                width: `${Math.max(1, pct(toMin(today.lunchEnd)) - pct(toMin(today.lunchStart)))}%`,
                top: 0,
                bottom: 0,
                backgroundColor: "var(--color-surface)",
                backgroundImage:
                  "repeating-linear-gradient(45deg, var(--color-border) 0 3px, transparent 3px 7px)",
              }}
            />
          </div>
          {/* 아래 눈금: 막대 양끝의 근무 시작·종료. 위에 같은 자리의 출근·퇴근 표시가 있으면 생략한다 */}
          <div style={{ position: "relative", height: 14, fontSize: 10, color: "var(--color-text-muted)", fontVariantNumeric: "tabular-nums" }}>
            {(!record || overtimeOnly) && <span style={{ position: "absolute", left: 0 }}>{today.workStart}</span>}
            {(!record?.clockOut || overtimeOnly) && <span style={{ position: "absolute", right: 0 }}>{today.workEnd}</span>}
          </div>
        </div>
    </div>
  );
}


type BarLabel = { key: string; center: number; name: string; time: string; color: string; weight: number };

const LABEL_GAP = 6;

// 막대 위 두 줄 표시(이름 / 시각). center 는 막대 안 위치(%)다. 표시 폭을 재서 가운데에 두되,
// 이웃과 겹치면 왼쪽부터 차례로 밀고, 오른쪽 끝을 넘으면 거꾸로 당겨 넣는다
function BarLabels({ labels }: { labels: BarLabel[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef(new Map<string, HTMLSpanElement>());
  const [lefts, setLefts] = useState<Record<string, number> | null>(null);
  const latest = useRef(labels);
  latest.current = labels;
  const signature = labels.map((l) => `${l.key}:${l.center.toFixed(2)}:${l.name}:${l.time}`).join("|");

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const layout = () => {
      const width = box.clientWidth;
      if (width === 0) return;
      const items = latest.current
        .map((l) => ({ key: l.key, center: (l.center / 100) * width, w: itemRefs.current.get(l.key)?.offsetWidth ?? 0 }))
        .sort((x, y) => x.center - y.center);
      const placed = items.map((it) => Math.min(Math.max(0, it.center - it.w / 2), Math.max(0, width - it.w)));
      for (let i = 1; i < items.length; i++) {
        placed[i] = Math.max(placed[i], placed[i - 1] + items[i - 1].w + LABEL_GAP);
      }
      for (let i = items.length - 1; i >= 0; i--) {
        const limit = i === items.length - 1 ? width - items[i].w : placed[i + 1] - LABEL_GAP - items[i].w;
        placed[i] = Math.max(0, Math.min(placed[i], limit));
      }
      const next: Record<string, number> = {};
      items.forEach((it, i) => (next[it.key] = Math.round(placed[i])));
      setLefts((current) =>
        current && Object.keys(current).length === items.length && items.every((it) => current[it.key] === next[it.key]) ? current : next,
      );
    };
    layout();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(layout);
    observer?.observe(box);
    return () => observer?.disconnect();
  }, [signature]);

  return (
    <div ref={boxRef} style={{ position: "relative", height: 28, fontSize: 10, lineHeight: "14px" }}>
      {labels.map((l) => {
        const left = lefts?.[l.key];
        return (
          <span
            key={l.key}
            ref={(el) => {
              if (el) itemRefs.current.set(l.key, el);
              else itemRefs.current.delete(l.key);
            }}
            style={{
              position: "absolute",
              top: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              whiteSpace: "nowrap",
              color: l.color,
              // 재기 전에는 퍼센트 위치에 가운데 정렬로 둔다
              ...(left === undefined ? { left: `${l.center}%`, transform: "translateX(-50%)" } : { left }),
            }}
          >
            <span style={{ fontWeight: l.weight }}>{l.name}</span>
            <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{l.time}</span>
          </span>
        );
      })}
    </div>
  );
}

function SummaryRow({ monthly }: { monthly: MonthlyAttendance }) {
  const s = monthly.summary;
  const items: [string, string][] = [
    ["출근", `${s.workedDays}일`],
    ["지각", `${s.lateDays}회`],
    ["조퇴", `${s.earlyLeaveDays}회`],
    ["총 근무", formatMinutes(s.totalWorkedMinutes)],
    ["초과 근무", formatMinutes(s.totalOvertimeMinutes)],
    ["결근", `${s.absentDays}일`],
  ];
  return (
    <dl style={{ display: "flex", gap: 32, margin: 0, padding: "16px 20px", borderBottom: "1px solid var(--color-border)", flexWrap: "wrap" }}>
      {items.map(([label, value]) => (
        <div key={label} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <dt style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{label}</dt>
          <dd style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "var(--color-text)", fontVariantNumeric: "tabular-nums" }}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// 뒤에서 참조하므로 타입만 다시 쓴다
export type { AttendanceRecord };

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
    minWidth: 128,
    padding: "14px 30px",
    fontSize: 16,
    fontWeight: 700,
    borderRadius: 999,
    boxShadow: background === "var(--color-button-bg)" ? "none" : "0 6px 16px color-mix(in srgb, var(--color-text) 14%, transparent)",
    border: "none",
    backgroundColor: background,
    color: "var(--color-primary-text)",
    cursor: "pointer",
  };
}

// 퇴근·초과 근무는 하루에 한 번 누르는 평범한 동작이라, 색을 꽉 채우지 않고 테두리로만 둔다.
// 빨간 덩어리가 카드에서 혼자 튀지 않게 하면서, 글자와 테두리 색으로 의미는 유지한다
function outlinePunchButtonStyle(accent: string): CSSProperties {
  return {
    minWidth: 128,
    padding: "13px 29px",
    fontSize: 16,
    fontWeight: 700,
    borderRadius: 999,
    border: `1.5px solid color-mix(in srgb, ${accent} 45%, transparent)`,
    backgroundColor: `color-mix(in srgb, ${accent} 8%, var(--color-surface))`,
    color: accent,
    cursor: "pointer",
  };
}
