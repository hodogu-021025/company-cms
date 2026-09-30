import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { OVERTIME_COLOR, formatClock, formatMinutes, overtimeMinutesSoFar, workedMinutesSoFar, type TodayAttendance } from "../../api/attendance";
import { holidayName } from "../../api/holidays";
import { onAttendanceChanged } from "../../lib/intranetStream";
import { useStreamConnected } from "../../lib/useIntranetStream";
import { usePoll } from "../../lib/usePoll";
import { LogoLoader } from "../LogoLoader";
import { loadTodayAttendance } from "./attendanceCache";

const ATTENDANCE_PATH = "/intranet/attendance";
const DONE_COLOR = "#16a34a";
// 실시간 연결이 끊겨 있으면 이 간격으로 다시 읽는다. 연결돼 있으면 서버 신호로 바로 바뀌므로 대비로만 읽는다
const POLL_MS = 60_000;
const FALLBACK_POLL_MS = 5 * 60_000;

// 왼쪽 카드 묶음 맨 위의 "오늘 근무" 카드. 지금 근무 상태를 한눈에 보여주고 근태 화면으로 이어진다.
// 출퇴근 버튼은 두지 않는다: 확인 단계·점심시간·18시 규칙은 근태 화면 한곳에서만 다룬다.
export function WorkStatusCard() {
  const { pathname } = useLocation();
  const [today, setToday] = useState<TodayAttendance | null>(null);
  const [error, setError] = useState(false);
  const connected = useStreamConnected();
  // 화면 이동 때 다시 읽을지 판단하는 데만 쓴다 (연결 상태가 바뀌었다고 다시 읽지는 않는다)
  const connectedRef = useRef(connected);
  useEffect(() => {
    connectedRef.current = connected;
  }, [connected]);
  const refresh = usePoll(
    (isLatest) =>
      loadTodayAttendance()
        .then((t) => {
          if (!isLatest()) return;
          setToday(t);
          setError(false);
        })
        .catch(() => {
          if (isLatest()) setError(true);
        }),
    connected ? FALLBACK_POLL_MS : POLL_MS,
  );
  // 출퇴근·18:00 자동 퇴근·초과 근무가 바뀌면 서버 신호로 바로 다시 읽는다
  useEffect(() => onAttendanceChanged(() => refresh()), [refresh]);
  // 실시간 연결이 끊겨 있을 때는 인트라넷 화면을 옮길 때도 다시 읽는다 (근태 화면에서 누르고 돌아온 경우).
  // 연결돼 있으면 바뀐 순간 신호가 왔으므로 읽지 않는다. 처음 읽기는 usePoll 이 한다
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (!connectedRef.current) refresh();
  }, [pathname, refresh]);

  return (
    <aside className="today-card" aria-label="오늘 근무">
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
        <strong style={{ fontSize: 15, color: "var(--color-text)" }}>오늘 근무</strong>
        <Link to={ATTENDANCE_PATH} style={{ flexShrink: 0, fontSize: 12, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}>
          근태 ›
        </Link>
      </div>
      {/* 본문은 알림·오늘 할 일 카드의 빈 상태 상자와 같은 판(테두리·배경) 안에 둔다 */}
      <div style={bodyPanelStyle}>
        {today !== null ? (
          // 새 응답마다 서버 시각에서 다시 센다
          <WorkStatus key={today.now} today={today} />
        ) : error ? (
          <p style={mutedStyle}>근무 상태를 불러오지 못했습니다.</p>
        ) : (
          // 판이 가로 flex 라 로더가 내용 폭으로 줄어 왼쪽에 붙지 않게 판 전체 폭을 쓴다
          <LogoLoader size={20} label="근무 상태 불러오는 중" style={{ padding: "6px 0", flex: 1 }} />
        )}
      </div>
    </aside>
  );
}

// 상태 점·문구·한 줄 설명. 근무 시간은 서버 시각(today.now)에서 시작해 1분마다 올린다 (근태 화면과 같은 방식)
function WorkStatus({ today }: { today: TodayAttendance }) {
  const record = today.record;
  const working = !!record && !record.clockOut;
  const overtimeRunning = !!record?.overtimeStart && !record.overtimeEnd;
  const [ticks, setTicks] = useState(0);
  // 근무 중·초과 근무 중에는 시간이 올라가고, 출근 전에는 근무 종료를 넘기는 순간 문구가 바뀐다
  const ticking = working || overtimeRunning || !record;
  useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => setTicks((t) => t + 1), 60_000);
    return () => window.clearInterval(timer);
  }, [ticking]);

  const nowMs = new Date(today.now).getTime() + ticks * 60_000;
  const now = new Date(nowMs);
  const nowHhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  let color = "var(--color-text-muted)";
  let title: string;
  let detail: string | null = null;
  if (!record) {
    if (!today.workday) {
      title = holidayName(today.date) ?? "주말";
    } else if (nowHhmm >= today.workEnd) {
      title = "근무 시간 종료";
      detail = "초과 근무는 근태에서 시작할 수 있어요";
    } else {
      title = "출근 전";
      detail = `${today.workStart} 시작`;
    }
  } else if (overtimeRunning) {
    color = OVERTIME_COLOR;
    title = `${formatMinutes(overtimeMinutesSoFar(record, nowMs))} 초과 근무 중`;
    detail = `${formatClock(record.overtimeStart!)} 시작`;
  } else if (working && today.workday && record.workDate === today.date && nowHhmm >= today.lunchStart && nowHhmm < today.lunchEnd) {
    // 근무 중인데 점심시간이면 '점심시간' (근무 시간은 13:00 까지 멈춰 있다)
    title = "점심시간";
    detail = `${formatClock(record.clockIn)} 출근 · ${formatMinutes(workedMinutesSoFar(record, today.lunchStart, today.lunchEnd, nowMs))} 근무`;
  } else if (working) {
    color = "var(--color-primary)";
    title = `${formatMinutes(workedMinutesSoFar(record, today.lunchStart, today.lunchEnd, nowMs))} 근무 중`;
    const clockIn = formatClock(record.clockIn);
    if (record.workDate !== today.date) {
      // 자정을 넘겨 일하는 중: 어제 기록이 아직 열려 있다
      detail = `${Number(record.workDate.slice(5, 7))}월 ${Number(record.workDate.slice(8, 10))}일 ${clockIn} 출근, 아직 퇴근 전`;
    } else {
      // 퇴근 예정 시각은 적지 않고 출근 시각만
      detail = `${clockIn} 출근`;
    }
  } else if (record.overtimeOnly) {
    color = DONE_COLOR;
    title = `초과 근무 ${formatMinutes(record.overtimeMinutes)}`;
    detail = record.overtimeStart && record.overtimeEnd ? `${formatClock(record.overtimeStart)}~${formatClock(record.overtimeEnd)}` : null;
  } else {
    color = DONE_COLOR;
    title = "퇴근 완료";
    detail = `${formatClock(record.clockIn)} 출근 · ${formatClock(record.clockOut!)} 퇴근`;
    if (record.overtimeMinutes > 0) detail += ` · 초과 ${formatMinutes(record.overtimeMinutes)}`;
  }

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span
          aria-hidden="true"
          style={{ flexShrink: 0, width: 8, height: 8, borderRadius: 999, backgroundColor: color, boxShadow: `0 0 0 3px color-mix(in srgb, ${color} 20%, transparent)` }}
        />
        {/* 1분마다 바뀌는 글이라 aria-live 는 붙이지 않는다 (낭독기가 매분 읽어 주지 않게) */}
        <strong style={{ fontSize: 17, fontWeight: 800, color: "var(--color-text)" }}>{title}</strong>
      </div>
      {detail && <p style={{ ...mutedStyle, margin: "4px 0 0 18px", fontVariantNumeric: "tabular-nums" }}>{detail}</p>}
    </div>
  );
}

const mutedStyle = { margin: 0, fontSize: 13, color: "var(--color-text-muted)" } as const;
// EmptyStateCard(compact) 와 같은 판: 다른 카드들의 본문 상자와 크기·색이 맞는다
const bodyPanelStyle = { padding: 14, minHeight: 84, display: "flex", alignItems: "center", backgroundColor: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 12 } as const;
