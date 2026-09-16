import { useEffect, useRef, useState, type CSSProperties } from "react";
import { holidayName, useHolidays, yearsAround } from "../api/holidays";

// 날짜 입력. 브라우저가 그리는 달력(input type="date")은 페이지에서 손댈 수 없어 공휴일을 표시할 수 없다.
// 그래서 달력을 직접 그린다. 칸에 마우스를 올리면 공휴일 이름이 뜨고, 숫자는 일요일·공휴일이 빨간색이다.
// 직접 입력(YYYY-MM-DD)도 그대로 된다.
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseKey(key: string): Date | null {
  if (!DATE_PATTERN.test(key)) return null;
  const date = new Date(`${key}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function monthGrid(month: Date): Date[][] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const cursor = new Date(first);
  cursor.setDate(1 - first.getDay()); // 일요일 시작
  const weeks: Date[][] = [];
  for (let w = 0; w < 6; w++) {
    const week: Date[] = [];
    for (let d = 0; d < 7; d++) {
      week.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}

interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  // 이 날짜보다 앞은 고를 수 없다 (종료일이 시작일보다 앞서지 않게)
  min?: string;
  required?: boolean;
  style?: CSSProperties;
}

export function DatePicker({ value, onChange, ariaLabel, min, required, style }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value);
  const [month, setMonth] = useState(() => parseKey(value) ?? new Date());
  const rootRef = useRef<HTMLDivElement>(null);

  useHolidays(yearsAround(month));

  // 밖에서 값이 바뀌면(초기화 등) 입력칸도 따라간다
  useEffect(() => setText(value), [value]);

  // 달력을 열 때는 고른 달부터 보여준다
  useEffect(() => {
    if (open) setMonth(parseKey(value) ?? new Date());
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function typeDate(next: string) {
    setText(next);
    // 형식이 맞을 때만 밖으로 보낸다 (타이핑 도중의 반쪽 값으로 다른 화면이 흔들리지 않게)
    if (next === "" || DATE_PATTERN.test(next)) onChange(next);
  }

  function pick(date: Date) {
    const key = toDateKey(date);
    setText(key);
    onChange(key);
    setOpen(false);
  }

  const selected = parseKey(value);
  const todayKey = toDateKey(new Date());

  return (
    <div ref={rootRef} style={{ position: "relative" }}>
      <input
        type="text"
        inputMode="numeric"
        placeholder="YYYY-MM-DD"
        value={text}
        onChange={(e) => typeDate(e.target.value.trim())}
        required={required}
        aria-label={ariaLabel}
        style={{ ...style, paddingRight: 34 }}
      />
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`${ariaLabel} 달력`}
        aria-expanded={open}
        style={{
          position: "absolute",
          right: 6,
          top: "50%",
          transform: "translateY(-50%)",
          background: "none",
          border: "none",
          padding: 4,
          cursor: "pointer",
          color: "var(--color-text-muted)",
          display: "flex",
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      </button>

      {open && (
        <div role="dialog" aria-label={`${ariaLabel} 선택`} style={panelStyle}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
            <button type="button" aria-label="이전 달" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} style={navButtonStyle}>
              ‹
            </button>
            <strong style={{ fontSize: 13, color: "var(--color-text)" }}>
              {month.getFullYear()}년 {String(month.getMonth() + 1).padStart(2, "0")}월
            </strong>
            <button type="button" aria-label="다음 달" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} style={navButtonStyle}>
              ›
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 32px)" }}>
            {WEEKDAYS.map((day, i) => (
              <span key={day} style={{ textAlign: "center", fontSize: 11, padding: "2px 0", color: i === 0 ? "var(--color-danger)" : i === 6 ? "var(--color-primary)" : "var(--color-text-muted)" }}>
                {day}
              </span>
            ))}
            {monthGrid(month).flat().map((date) => {
              const key = toDateKey(date);
              const holiday = holidayName(key);
              const inMonth = date.getMonth() === month.getMonth();
              const disabled = min !== undefined && min !== "" && key < min;
              const isSelected = selected !== null && key === toDateKey(selected);
              const weekday = date.getDay();
              const red = weekday === 0 || holiday !== null;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  onClick={() => pick(date)}
                  title={holiday ?? undefined}
                  aria-label={`${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일${holiday ? ` ${holiday}` : ""}`}
                  style={{
                    width: 32,
                    height: 30,
                    border: "none",
                    borderRadius: 6,
                    background: isSelected ? "var(--color-primary)" : "transparent",
                    color: isSelected
                      ? "var(--color-primary-text)"
                      : red
                        ? "var(--color-danger)"
                        : weekday === 6
                          ? "var(--color-primary)"
                          : "var(--color-text)",
                    opacity: disabled ? 0.35 : inMonth ? 1 : 0.45,
                    fontWeight: key === todayKey ? 800 : 500,
                    fontSize: 13,
                    cursor: disabled ? "default" : "pointer",
                    font: "inherit",
                  }}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
            <button type="button" onClick={() => { setText(""); onChange(""); setOpen(false); }} style={footerButtonStyle}>
              지우기
            </button>
            <button type="button" onClick={() => pick(new Date())} style={footerButtonStyle}>
              오늘
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const panelStyle: CSSProperties = {
  position: "absolute",
  zIndex: 30,
  top: "calc(100% + 4px)",
  left: 0,
  padding: 10,
  borderRadius: 10,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  boxShadow: "0 10px 24px rgba(0, 0, 0, 0.15)",
};

const navButtonStyle: CSSProperties = {
  border: "none",
  background: "none",
  cursor: "pointer",
  fontSize: 16,
  lineHeight: 1,
  padding: "2px 8px",
  color: "var(--color-text)",
};

const footerButtonStyle: CSSProperties = {
  border: "none",
  background: "none",
  cursor: "pointer",
  fontSize: 12,
  color: "var(--color-primary)",
  padding: 4,
};
