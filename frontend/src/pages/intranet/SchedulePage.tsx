import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import {
  SCHEDULE_TYPE_COLOR,
  SCHEDULE_TYPE_LABEL,
  chipBackground,
  createSchedule,
  deleteSchedule,
  fetchSchedules,
  formatHourRange,
  ownerLabel,
  toDateKey,
  updateSchedule,
  type Schedule,
  type ScheduleInput,
  type ScheduleType,
} from "../../api/schedules";
import { useAuth } from "../../auth/AuthContext";
import { isAdmin } from "../../api/types";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { SelectMenu } from "../../components/SelectMenu";
import { holidayName, useHolidays, yearsAround } from "../../api/holidays";
import { fetchLeaveCalendar, LEAVE_TYPE_LABEL, onLeaveApprovalsChanged, type LeaveCalendarEntry } from "../../api/leaves";
import { useHourTick } from "../../lib/useHourTick";
import { panelCardStyle } from "../../styles/shared";

// 인트라넷 일정: 월간 달력. 일자 칸을 누르면 그 주 아래로 칸이 확장되어 0~23시 1시간 단위 슬롯이 나오고,
// 빈 슬롯을 두 번 눌러(시작 → 마지막) 범위를 잡은 뒤 입력 폼에서 종류·제목을 정한다. 외부 달력 라이브러리 없이 직접 그린다.
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
// 휴가 칩 색 (일정 종류 색과 겹치지 않게)
const LEAVE_CHIP_COLOR = "#0d9488";
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MAX_CHIPS = 3;

type DayCell = { key: string; date: Date; inMonth: boolean };

function buildMonthGrid(month: Date): DayCell[][] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first);
  start.setDate(first.getDate() - first.getDay()); // 일요일 시작
  const weeks: DayCell[][] = [];
  const cursor = new Date(start);
  // 마지막 날이 포함될 때까지 주 단위로 채운다 (4~6주)
  do {
    const week: DayCell[] = [];
    for (let i = 0; i < 7; i++) {
      week.push({ key: toDateKey(cursor), date: new Date(cursor), inMonth: cursor.getMonth() === month.getMonth() });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
  } while (cursor.getMonth() === month.getMonth());
  return weeks;
}

export function SchedulePage() {
  const { user } = useAuth();
  const myUserId = user?.userId ?? null;
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  // 이 달을 그리는 데 필요한 해의 공휴일을 받아 둔다 (달력은 앞뒤 달에 걸친다)
  useHolidays(yearsAround(month));
  const [schedules, setSchedules] = useState<Schedule[] | null>(null);
  const [leaves, setLeaves] = useState<LeaveCalendarEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  // 닫을 때 바로 없애지 않고 닫힘 애니메이션이 끝날 때까지 편집기를 남겨 둔다
  const [closingKey, setClosingKey] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const weeks = useMemo(() => buildMonthGrid(month), [month]);
  const rangeFrom = weeks[0][0].key;
  const rangeTo = weeks[weeks.length - 1][6].key;

  useEffect(() => {
    let cancelled = false;
    fetchSchedules(rangeFrom, rangeTo)
      .then((list) => {
        if (cancelled) return;
        setSchedules(list);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        // 이전 달의 일정이 오류와 함께 남아 새 달의 것처럼 보이지 않게 비운다
        setSchedules(null);
        setError(err instanceof ApiError ? err.message : "일정을 불러오지 못했습니다.");
      });
    return () => {
      cancelled = true;
    };
  }, [rangeFrom, rangeTo, reloadKey]);

  // 휴가는 일정과 함께 달력에 얹는다. 내 휴가(대기 포함)와 같은 부서의 승인된 휴가만 온다.
  // 실패해도 일정은 그대로 보여준다 (부가 정보라 화면을 막지 않는다)
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetchLeaveCalendar(rangeFrom, rangeTo)
        .then((list) => !cancelled && setLeaves(list))
        .catch(() => !cancelled && setLeaves([]));
    void load();
    // 휴가를 내거나 승인·반려가 나면 달력도 따라 바뀐다
    const stop = onLeaveApprovalsChanged(() => void load());
    return () => {
      cancelled = true;
      stop();
    };
  }, [rangeFrom, rangeTo, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const byDate = useMemo(() => {
    const map = new Map<string, Schedule[]>();
    for (const s of schedules ?? []) {
      const list = map.get(s.date) ?? [];
      list.push(s);
      map.set(s.date, list);
    }
    return map;
  }, [schedules]);

  // 휴가는 기간이라 걸치는 날마다 칸에 넣는다 (달력 밖으로 나가는 부분은 자른다)
  const leavesByDate = useMemo(() => {
    const map = new Map<string, LeaveCalendarEntry[]>();
    for (const leave of leaves) {
      const from = leave.startDate < rangeFrom ? rangeFrom : leave.startDate;
      const to = leave.endDate > rangeTo ? rangeTo : leave.endDate;
      for (const day = new Date(`${from}T00:00:00`); toDateKey(day) <= to; day.setDate(day.getDate() + 1)) {
        const key = toDateKey(day);
        map.set(key, [...(map.get(key) ?? []), leave]);
      }
    }
    return map;
  }, [leaves, rangeFrom, rangeTo]);

  // 자정이 지나면 오늘 표시도 옮겨 간다
  const todayKey = toDateKey(new Date(useHourTick()));

  function closeEditor() {
    if (selectedKey === null) return;
    setClosingKey(selectedKey);
    setSelectedKey(null);
  }
  function toggleDay(key: string) {
    if (selectedKey === key) {
      closeEditor();
      return;
    }
    setClosingKey(null);
    setSelectedKey(key);
  }
  // 달을 옮기면 이전 달의 일정·휴가를 비우고 로딩을 보여준다 (새 달을 받는 동안 "일정 없음"처럼 보이지 않게)
  function showMonth(next: Date) {
    if (next.getFullYear() === month.getFullYear() && next.getMonth() === month.getMonth()) return;
    setMonth(next);
    setSchedules(null);
    setLeaves([]);
    setError(null);
    setSelectedKey(null);
    setClosingKey(null);
  }
  function moveMonth(delta: number) {
    showMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1));
  }
  // 이번 달로 돌아간다 (날짜 칸은 자동으로 열지 않는다)
  function goThisMonth() {
    const now = new Date();
    showMonth(new Date(now.getFullYear(), now.getMonth(), 1));
  }
  // 열려 있거나 닫히는 중인 날짜
  const displayKey = selectedKey ?? closingKey;

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 48px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
          <h1 style={{ margin: 0, fontSize: 22, color: "var(--color-text)" }}>
            {month.getFullYear()}년 {month.getMonth() + 1}월
          </h1>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" onClick={() => moveMonth(-1)} style={navButtonStyle} aria-label="이전 달">‹</button>
            <button type="button" onClick={goThisMonth} style={navButtonStyle}>이번 달</button>
            <button type="button" onClick={() => moveMonth(1)} style={navButtonStyle} aria-label="다음 달">›</button>
          </div>
        </div>

        <div style={{ display: "flex", gap: 14, marginBottom: 10, fontSize: 12, color: "var(--color-text-muted)" }}>
          {(Object.keys(SCHEDULE_TYPE_LABEL) as ScheduleType[]).map((type) => (
            <span key={type} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: SCHEDULE_TYPE_COLOR[type] }} />
              {SCHEDULE_TYPE_LABEL[type]}
            </span>
          ))}
        </div>

        {error && <p style={{ margin: "0 0 12px", color: "var(--color-danger)", fontSize: 14 }}>{error}</p>}
        {schedules === null && !error && <LogoLoader />}

        <div style={{ ...panelCardStyle, padding: 0, overflow: "hidden" }}>
          <div className="schedule-grid" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
            {WEEKDAYS.map((d, i) => (
              <div key={d} style={{ padding: "10px 0", textAlign: "center", fontSize: 12, fontWeight: 700, color: i === 0 ? "var(--color-danger)" : i === 6 ? "var(--color-primary)" : "var(--color-text-muted)", borderBottom: "1px solid var(--color-border)" }}>
                {d}
              </div>
            ))}
            {weeks.map((week, wi) => {
              const selectedIndex = week.findIndex((c) => c.key === displayKey);
              return (
                <WeekRow
                  key={wi}
                  week={week}
                  byDate={byDate}
                  leavesByDate={leavesByDate}
                  todayKey={todayKey}
                  selectedIndex={selectedIndex}
                  closing={selectedKey === null && closingKey !== null}
                  myUserId={myUserId}
                  onSelect={toggleDay}
                  onChanged={reload}
                  onClose={closeEditor}
                  onClosed={() => setClosingKey(null)}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function WeekRow({
  week,
  byDate,
  leavesByDate,
  todayKey,
  selectedIndex,
  closing,
  myUserId,
  onSelect,
  onChanged,
  onClose,
  onClosed,
}: {
  week: DayCell[];
  byDate: Map<string, Schedule[]>;
  leavesByDate: Map<string, LeaveCalendarEntry[]>;
  todayKey: string;
  selectedIndex: number;
  closing: boolean;
  myUserId: number | null;
  onSelect: (key: string) => void;
  onChanged: () => void;
  onClose: () => void;
  onClosed: () => void;
}) {
  return (
    <>
      {week.map((cell, i) => {
        const items = byDate.get(cell.key) ?? [];
        const selected = i === selectedIndex && !closing;
        const isToday = cell.key === todayKey;
        const holiday = holidayName(cell.key);
        const leaveCount = (leavesByDate.get(cell.key) ?? []).length;
        // 화면 낭독기가 칸 안의 글을 이어 읽지 않고 날짜와 건수를 한 번에 읽게 한다
        const cellLabel = [
          `${cell.date.getMonth() + 1}월 ${cell.date.getDate()}일 ${WEEKDAYS[cell.date.getDay()]}요일`,
          isToday ? "오늘" : null,
          holiday,
          items.length > 0 ? `일정 ${items.length}건` : "일정 없음",
          leaveCount > 0 ? `휴가 ${leaveCount}명` : null,
        ]
          .filter(Boolean)
          .join(", ");
        return (
          <button
            key={cell.key}
            type="button"
            onClick={() => onSelect(cell.key)}
            className={`schedule-day${selected ? " is-selected" : ""}`}
            aria-pressed={selected}
            aria-label={cellLabel}
            style={{
              minHeight: 96,
              padding: "8px 8px 6px",
              textAlign: "left",
              border: "none",
              borderTop: "1px solid var(--color-border)",
              borderLeft: i === 0 ? "none" : "1px solid var(--color-border)",
              backgroundColor: selected ? "color-mix(in srgb, var(--color-primary) 8%, transparent)" : "transparent",
              color: cell.inMonth ? "var(--color-text)" : "var(--color-text-muted)",
              opacity: cell.inMonth ? 1 : 0.55,
              cursor: "pointer",
              display: "flex",
              flexDirection: "column",
              gap: 4,
              font: "inherit",
            }}
          >
            <span
              style={{
                alignSelf: "flex-start",
                minWidth: 24,
                height: 24,
                padding: "0 6px",
                borderRadius: 12,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 13,
                fontWeight: isToday ? 800 : 600,
                color: isToday
                  ? "var(--color-primary-text)"
                  : i === 0 || holiday
                    ? "var(--color-danger)"
                    : i === 6
                      ? "var(--color-primary)"
                      : "inherit",
                backgroundColor: isToday ? "var(--color-primary)" : "transparent",
              }}
            >
              {cell.date.getDate()}
            </span>
            {/* 공휴일 이름은 일정보다 위에 둔다. 그날 일정이 많아도 왜 쉬는 날인지는 늘 보이게 한다 */}
            {holiday && (
              <span style={{ fontSize: 11, lineHeight: "14px", fontWeight: 600, color: "var(--color-danger)" }}>{holiday}</span>
            )}
            {/* 휴가는 일정보다 먼저 보여준다. 그날 누가 없는지가 일정을 잡을 때 먼저 필요한 정보다 */}
            {(leavesByDate.get(cell.key) ?? []).map((leave) => {
              const label = `${leave.mine ? "" : `${leave.userName} `}${LEAVE_TYPE_LABEL[leave.type]}`;
              const pending = leave.status === "PENDING";
              return (
                <span
                  key={`leave-${leave.id}`}
                  className="schedule-chip"
                  title={`${leave.userName}${leave.department && !leave.mine ? ` (${leave.department})` : ""} ${LEAVE_TYPE_LABEL[leave.type]}${pending ? " (승인 대기)" : ""}`}
                  style={{
                    fontSize: 11,
                    lineHeight: "16px",
                    padding: "0 6px",
                    borderRadius: 4,
                    color: pending ? LEAVE_CHIP_COLOR : "#fff",
                    backgroundColor: pending ? "transparent" : chipBackground(LEAVE_CHIP_COLOR),
                    border: pending ? `1px dashed ${LEAVE_CHIP_COLOR}` : "none",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {label}
                  {pending ? " 대기" : ""}
                </span>
              );
            })}
            {items.slice(0, MAX_CHIPS).map((s) => (
              <span
                key={s.id}
                className="schedule-chip"
                title={`${formatHourRange(s.startHour, s.endHour)} ${s.title}`}
                style={{
                  fontSize: 11,
                  lineHeight: "16px",
                  padding: "0 6px",
                  borderRadius: 4,
                  color: "#fff",
                  backgroundColor: chipBackground(SCHEDULE_TYPE_COLOR[s.type]),
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {String(s.startHour).padStart(2, "0")}시 {s.title}
              </span>
            ))}
            {items.length > MAX_CHIPS && <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>+{items.length - MAX_CHIPS}</span>}
          </button>
        );
      })}
      {selectedIndex >= 0 && (
        <DayEditor
          // 날짜가 바뀌면 새로 마운트해 열려 있던 입력 폼·안내를 초기화한다
          key={week[selectedIndex].key}
          cell={week[selectedIndex]}
          columnIndex={selectedIndex}
          items={byDate.get(week[selectedIndex].key) ?? []}
          closing={closing}
          myUserId={myUserId}
          onChanged={onChanged}
          onClose={onClose}
          onClosed={onClosed}
        />
      )}
    </>
  );
}

// 선택한 날짜 칸 아래로 펼쳐지는 시간표. 주(row) 전체 폭을 쓰고, 어느 칸에서 열렸는지 작은 삼각형으로 가리킨다.
const EDITOR_CLOSE_MS = 200;

function DayEditor({
  cell,
  columnIndex,
  items,
  closing,
  myUserId,
  onChanged,
  onClose,
  onClosed,
}: {
  cell: DayCell;
  columnIndex: number;
  items: Schedule[];
  closing: boolean;
  myUserId: number | null;
  onChanged: () => void;
  onClose: () => void;
  onClosed: () => void;
}) {
  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(onClosed, EDITOR_CLOSE_MS + 50);
    return () => window.clearTimeout(timer);
  }, [closing, onClosed]);
  // 열려 있는 입력 폼: 새 일정(startHour~endHour) 또는 기존 일정 수정(schedule).
  // seq 는 폼을 새로 열 때만 바뀐다 — 폼 안에서 시간을 고치면 범위만 따라오고 폼은 그대로다
  // (예전에는 시작 시간을 바꾸면 폼이 새로 그려져 적던 제목·내용이 지워지고 종류가 팀일정으로 돌아갔다)
  const [draft, setDraft] = useState<{ startHour: number; endHour: number; schedule: Schedule | null; seq: number } | null>(null);
  const draftSeq = useRef(0);
  const [message, setMessage] = useState<string | null>(null);
  // 빈 슬롯을 두 번 눌러 범위를 정한다: 첫 클릭 = 시작 시간, 두 번째 클릭 = 마지막 시간(그 시간대까지 포함)
  const [pendingStart, setPendingStart] = useState<number | null>(null);
  const [hoverHour, setHoverHour] = useState<number | null>(null);

  function pickSlot(h: number) {
    if (pendingStart === null) {
      setPendingStart(h);
      setDraft(null);
      return;
    }
    const from = Math.min(pendingStart, h);
    const to = Math.max(pendingStart, h);
    setPendingStart(null);
    setHoverHour(null);
    setDraft({ startHour: from, endHour: to + 1, schedule: null, seq: ++draftSeq.current });
  }
  // 범위를 고르는 중에는 커서가 올라간 슬롯까지, 입력칸이 열린 뒤에는 폼에 적힌 시간 범위를 회색으로 칠해 준다.
  // 입력칸에서 시작·종료 시간을 바꾸면 onRangeChange 로 draft 가 따라와 칠해진 범위도 같이 움직인다.
  const highlightFrom = pendingStart !== null ? Math.min(pendingStart, hoverHour ?? pendingStart) : draft ? draft.startHour : null;
  const highlightTo = pendingStart !== null ? Math.max(pendingStart, hoverHour ?? pendingStart) : draft ? draft.endHour - 1 : null;
  const inHighlight = (h: number) => highlightFrom !== null && highlightTo !== null && h >= highlightFrom && h <= highlightTo;
  // 시작 칸은 조금 더 진하게
  const highlightStart = pendingStart ?? (draft ? draft.startHour : null);

  // 같은 시간대의 일정이 겹치면 옆 칸(lane)으로 비켜 놓는다
  const laned = useMemo(() => {
    const sorted = [...items].sort((a, b) => a.startHour - b.startHour || a.endHour - b.endHour);
    const laneEnds: number[] = [];
    return sorted.map((s) => {
      let lane = laneEnds.findIndex((end) => end <= s.startHour);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(s.endHour);
      } else {
        laneEnds[lane] = s.endHour;
      }
      return { schedule: s, lane };
    });
  }, [items]);
  const laneCount = Math.max(1, ...laned.map((l) => l.lane + 1));

  const holiday = holidayName(cell.key);
  const label = `${cell.date.getMonth() + 1}월 ${cell.date.getDate()}일 (${WEEKDAYS[cell.date.getDay()]})${holiday ? ` · ${holiday}` : ""}`;

  async function handleDelete(schedule: Schedule) {
    if (!window.confirm(`"${schedule.title}" 일정을 삭제할까요?`)) return;
    try {
      await deleteSchedule(schedule.id);
      setDraft(null);
      onChanged();
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "일정을 삭제하지 못했습니다.");
    }
  }

  return (
    <div
      className={`schedule-editor${closing ? " is-closing" : ""}`}
      onAnimationEnd={(e) => {
        if (closing && e.animationName === "schedule-editor-out") onClosed();
      }}
      style={{ gridColumn: "1 / -1", position: "relative", borderTop: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)", pointerEvents: closing ? "none" : "auto" }}
    >
      {/* 열린 칸을 가리키는 삼각형: 7칸 중 columnIndex 번째 칸의 가운데 */}
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          top: -7,
          left: `calc(${(columnIndex + 0.5) * (100 / 7)}% - 6px)`,
          width: 12,
          height: 12,
          transform: "rotate(45deg)",
          backgroundColor: "var(--color-surface)",
          borderLeft: "1px solid var(--color-border)",
          borderTop: "1px solid var(--color-border)",
        }}
      />
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px 10px", flexWrap: "wrap" }}>
        <strong style={{ fontSize: 15, color: "var(--color-text)" }}>{label}</strong>
        <span style={{ fontSize: 12, color: pendingStart === null ? "var(--color-text-muted)" : "var(--color-text)", fontWeight: pendingStart === null ? 400 : 600 }}>
          {pendingStart === null
            ? "시작 시간을 누르고 마지막 시간을 누르면 일정 입력칸이 열립니다 (일정이 이미 있는 시간은 왼쪽 시간 칸을 누르세요)"
            : `${String(pendingStart).padStart(2, "0")}:00 시작 · 마지막 시간을 누르세요`}
        </span>
        {pendingStart !== null && (
          <button type="button" onClick={() => { setPendingStart(null); setHoverHour(null); }} style={navButtonStyle}>
            선택 취소
          </button>
        )}
        <button type="button" onClick={onClose} style={{ ...navButtonStyle, marginLeft: "auto" }}>
          닫기
        </button>
      </div>
      {message && <p style={{ margin: "0 16px 8px", fontSize: 13, color: "var(--color-danger)" }}>{message}</p>}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: `56px repeat(${laneCount}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(24, 30px)`,
          margin: "0 16px 16px",
          border: "1px solid var(--color-border)",
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        {/* 왼쪽 시간 칸도 눌러서 범위를 잡을 수 있다. 이미 일정 블록이 덮고 있는 시간대에 새 일정을 겹쳐 넣을 때 쓴다 */}
        {HOURS.map((h) => {
          const inPreview = inHighlight(h);
          return (
            <button
              key={`t${h}`}
              type="button"
              className={`schedule-slot schedule-hour${inPreview ? " is-picking" : ""}`}
              onClick={() => pickSlot(h)}
              onMouseEnter={() => pendingStart !== null && setHoverHour(h)}
              onMouseLeave={() => pendingStart !== null && setHoverHour(null)}
              onFocus={() => pendingStart !== null && setHoverHour(h)}
              onBlur={() => pendingStart !== null && setHoverHour(null)}
              aria-label={pendingStart === null ? `${h}시 시간 칸에서 일정 추가` : `${h}시까지 선택 (시간 칸)`}
              aria-pressed={pendingStart === h}
              style={{
                gridColumn: 1,
                gridRow: h + 1,
                fontSize: 11,
                fontWeight: pendingStart === h ? 700 : 400,
                color: "var(--color-text-muted)",
                padding: "0 8px",
                display: "flex",
                alignItems: "center",
                border: "none",
                borderTop: h === 0 ? "none" : "1px solid var(--color-border)",
                borderRight: "1px solid var(--color-border)",
                backgroundColor: inPreview ? (highlightStart === h ? "var(--color-button-bg-hover)" : "var(--color-button-bg)") : "transparent",
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              {String(h).padStart(2, "0")}:00
            </button>
          );
        })}
        {HOURS.map((h) => {
          const inPreview = inHighlight(h);
          return (
            <button
              key={`s${h}`}
              type="button"
              className={`schedule-slot${inPreview ? " is-picking" : ""}`}
              onClick={() => pickSlot(h)}
              onMouseEnter={() => pendingStart !== null && setHoverHour(h)}
              onMouseLeave={() => pendingStart !== null && setHoverHour(null)}
              onFocus={() => pendingStart !== null && setHoverHour(h)}
              onBlur={() => pendingStart !== null && setHoverHour(null)}
              aria-label={pendingStart === null ? `${h}시에 일정 추가` : `${h}시까지 선택`}
              aria-pressed={pendingStart === h}
              style={{
                gridColumn: `2 / -1`,
                gridRow: h + 1,
                border: "none",
                borderTop: h === 0 ? "none" : "1px solid var(--color-border)",
                // 선택 중인 칸은 회색으로 칠한다 (시작 칸은 조금 더 진하게). 종류는 입력칸에서 정한다
                backgroundColor: inPreview ? (highlightStart === h ? "var(--color-button-bg-hover)" : "var(--color-button-bg)") : "transparent",
                cursor: "pointer",
              }}
            />
          );
        })}
        {laned.map(({ schedule: s, lane }) => (
          // 일정 블록: 본체를 누르면 수정 폼, 오른쪽 × 를 누르면 바로 삭제(확인 후). 버튼 안에 버튼을 둘 수 없어 div 로 감싼다
          <div
            key={s.id}
            style={{
              gridColumn: lane + 2,
              gridRow: `${s.startHour + 1} / ${s.endHour + 1}`,
              margin: "2px 4px",
              display: "flex",
              alignItems: "stretch",
              borderLeft: `3px solid ${SCHEDULE_TYPE_COLOR[s.type]}`,
              borderRadius: 4,
              backgroundColor: `color-mix(in srgb, ${SCHEDULE_TYPE_COLOR[s.type]} 18%, var(--color-surface))`,
              overflow: "hidden",
              zIndex: 1,
              minWidth: 0,
            }}
          >
            <button
              type="button"
              onClick={() => { setPendingStart(null); setDraft({ startHour: s.startHour, endHour: s.endHour, schedule: s, seq: ++draftSeq.current }); }}
              title={[formatHourRange(s.startHour, s.endHour), s.title, ownerLabel(s, myUserId)].filter(Boolean).join(" · ")}
              style={{
                flex: 1,
                minWidth: 0,
                padding: "2px 8px",
                border: "none",
                background: "transparent",
                color: "var(--color-text)",
                fontSize: 12,
                textAlign: "left",
                overflow: "hidden",
                cursor: s.editable ? "pointer" : "default",
                fontFamily: "inherit",
              }}
            >
              <span style={{ fontWeight: 700 }}>{s.title}</span>
              <span style={{ marginLeft: 6, color: "var(--color-text-muted)" }}>
                {formatHourRange(s.startHour, s.endHour)}
                {ownerLabel(s, myUserId) && ` · ${ownerLabel(s, myUserId)}`}
              </span>
            </button>
            {s.editable && (
              <button
                type="button"
                onClick={() => void handleDelete(s)}
                aria-label={`"${s.title}" 일정 삭제`}
                title="삭제"
                className="schedule-delete"
                style={{
                  flexShrink: 0,
                  width: 26,
                  border: "none",
                  background: "transparent",
                  color: "var(--color-text-muted)",
                  fontSize: 14,
                  lineHeight: 1,
                  cursor: "pointer",
                }}
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>

      {draft && (
        <ScheduleForm
          key={draft.schedule ? `edit-${draft.schedule.id}` : `new-${draft.seq}`}
          dateKey={cell.key}
          startHour={draft.startHour}
          endHour={draft.endHour}
          type="TEAM"
          schedule={draft.schedule}
          myUserId={myUserId}
          onSaved={() => {
            setDraft(null);
            onChanged();
          }}
          onCancel={() => setDraft(null)}
          onDelete={handleDelete}
          onRangeChange={(startHour, endHour) => setDraft((current) => (current ? { ...current, startHour, endHour } : current))}
        />
      )}
    </div>
  );
}

function ScheduleForm({
  dateKey,
  startHour: initialStart,
  endHour: initialEnd,
  type: defaultType,
  schedule,
  myUserId,
  onSaved,
  onCancel,
  onDelete,
  onRangeChange,
}: {
  dateKey: string;
  startHour: number;
  endHour: number;
  type: ScheduleType;
  schedule: Schedule | null;
  myUserId: number | null;
  onSaved: () => void;
  onCancel: () => void;
  onDelete: (schedule: Schedule) => void;
  // 폼에서 시작·종료 시간을 바꿀 때 시간표의 회색 표시를 맞추기 위해 알려 준다
  onRangeChange?: (startHour: number, endHour: number) => void;
}) {
  const readOnly = schedule !== null && !schedule.editable;
  const { user } = useAuth();
  // 고를 수 있는 종류 (서버 규칙과 같다): 회사일정은 관리자만(이미 회사일정인 것은 그대로 보여 준다),
  // 남의 일정(팀장·관리자가 고치는 팀일정)은 개인일정으로 바꿀 수 없다
  const mine = schedule === null || schedule.ownerId === myUserId;
  const typeOptions = (Object.keys(SCHEDULE_TYPE_LABEL) as ScheduleType[])
    .filter((t) => t !== "COMPANY" || isAdmin(user) || schedule?.type === "COMPANY")
    .filter((t) => t !== "PERSONAL" || mine)
    .map((t) => ({ value: t, label: SCHEDULE_TYPE_LABEL[t] }));
  const [title, setTitle] = useState(schedule?.title ?? "");
  const [description, setDescription] = useState(schedule?.description ?? "");
  const [startHour, setStartHour] = useState(schedule?.startHour ?? initialStart);
  const [endHour, setEndHour] = useState(schedule?.endHour ?? Math.min(24, Math.max(initialEnd, initialStart + 1)));
  const [type, setType] = useState<ScheduleType>(schedule?.type ?? defaultType);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (readOnly) return;
    setSubmitting(true);
    setError(null);
    const input: ScheduleInput = { date: dateKey, startHour, endHour, type, title: title.trim(), description: description.trim() || null };
    try {
      if (schedule) await updateSchedule(schedule.id, input);
      else await createSchedule(input);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "일정을 저장하지 못했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ margin: "0 16px 16px", padding: 14, border: `1px solid ${SCHEDULE_TYPE_COLOR[type]}`, borderRadius: 8, display: "grid", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <strong style={{ fontSize: 14, color: "var(--color-text)" }}>{schedule ? (readOnly ? "일정 보기" : "일정 수정") : "새 일정"}</strong>
        <SelectMenu ariaLabel="일정 종류" value={type} onChange={setType} disabled={readOnly} minWidth={110} options={typeOptions} />
        <SelectMenu
          ariaLabel="시작 시간"
          value={String(startHour)}
          disabled={readOnly}
          minWidth={92}
          options={HOURS.map((h) => ({ value: String(h), label: `${String(h).padStart(2, "0")}:00` }))}
          onChange={(value) => {
            const v = Number(value);
            const nextEnd = endHour <= v ? v + 1 : endHour;
            setStartHour(v);
            setEndHour(nextEnd);
            onRangeChange?.(v, nextEnd);
          }}
        />
        <span style={{ color: "var(--color-text-muted)" }}>~</span>
        <SelectMenu
          ariaLabel="종료 시간"
          value={String(endHour)}
          disabled={readOnly}
          minWidth={92}
          options={HOURS.filter((h) => h > startHour).concat(24).map((h) => ({ value: String(h), label: `${String(h).padStart(2, "0")}:00` }))}
          onChange={(value) => {
            const v = Number(value);
            setEndHour(v);
            onRangeChange?.(startHour, v);
          }}
        />
        {schedule && ownerLabel(schedule, myUserId) && (
          <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>작성: {ownerLabel(schedule, myUserId)}</span>
        )}
      </div>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="일정 제목"
        required
        maxLength={100}
        readOnly={readOnly}
        autoFocus={!readOnly}
        style={fieldStyle}
      />
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="내용 (선택)"
        rows={2}
        maxLength={2000}
        readOnly={readOnly}
        style={{ ...fieldStyle, resize: "vertical", fontFamily: "inherit" }}
      />
      {error && <p style={{ margin: 0, fontSize: 13, color: "var(--color-danger)" }}>{error}</p>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        {schedule && !readOnly && (
          <button type="button" onClick={() => onDelete(schedule)} style={{ ...navButtonStyle, marginRight: "auto", borderColor: "var(--color-danger)", color: "var(--color-danger)" }}>
            삭제
          </button>
        )}
        <button type="button" onClick={onCancel} style={navButtonStyle}>
          {readOnly ? "닫기" : "취소"}
        </button>
        {!readOnly && (
          <button type="submit" disabled={submitting || !title.trim()} style={{ ...navButtonStyle, backgroundColor: "var(--color-primary)", borderColor: "var(--color-primary)", color: "var(--color-primary-text)" }}>
            {submitting ? <LogoLoader inline label="저장 중" /> : "저장"}
          </button>
        )}
      </div>
    </form>
  );
}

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

const fieldStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "8px 10px",
  fontSize: 14,
  borderRadius: 6,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-bg)",
  color: "var(--color-text)",
};
