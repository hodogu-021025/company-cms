import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { isEmployee } from "../../api/types";
import { SCHEDULE_TYPE_COLOR, SCHEDULE_TYPE_LABEL, fetchSchedules, formatHourRange, onSchedulesChanged, ownerLabel, toDateKey, type Schedule } from "../../api/schedules";
import { useAuth } from "../../auth/AuthContext";
import { isIntranetPath } from "../../data/navMenus";
import { LeaveApprovalCard } from "./LeaveApprovalCard";

// 인트라넷 모든 화면의 왼쪽 빈 공간에 고정되는 "오늘 할 일" 카드. 오늘 일정을 시간순으로 보여주고 일정 페이지로 이어진다.
// 바로 위에 팀장·관리자용 "휴가 신청 승인 필요" 카드가 붙는다 (.today-stack 이 둘을 세로로 쌓는다).
// 넓은 화면(1560px 이상)에서만 보인다 — 그보다 좁으면 본문과 겹치므로 CSS 에서 숨긴다.
export function TodayScheduleCard() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const [schedules, setSchedules] = useState<Schedule[] | null>(null);
  const [error, setError] = useState(false);
  // 눌러서 펼친 일정(세부 내용 표시)
  const [openId, setOpenId] = useState<number | null>(null);

  const active = !loading && isEmployee(user) && isIntranetPath(pathname);
  const today = new Date();
  const todayKey = toDateKey(today);
  const myUserId = user?.userId ?? null;

  // 일정 페이지에서 일정을 추가·수정·삭제하면 바로 알림이 와서 값이 올라가고, 아래 effect 가 다시 읽는다
  const [version, setVersion] = useState(0);
  useEffect(() => onSchedulesChanged(() => setVersion((v) => v + 1)), []);

  // 인트라넷 화면 사이를 오갈 때마다, 그리고 일정이 바뀔 때마다 다시 읽는다
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    fetchSchedules(todayKey, todayKey)
      .then((list) => {
        if (cancelled) return;
        setSchedules(list);
        setError(false);
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [active, todayKey, pathname, version]);

  if (!active) return null;

  const now = today.getHours();
  const items = schedules ?? [];
  const label = `${today.getMonth() + 1}월 ${today.getDate()}일 (${["일", "월", "화", "수", "목", "금", "토"][today.getDay()]})`;

  return (
    <div className="today-stack">
    <LeaveApprovalCard />
    <aside className="today-card" aria-label="오늘 할 일">
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
        <strong style={{ fontSize: 15, color: "var(--color-text)" }}>오늘 할 일</strong>
        <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{label}</span>
      </div>

      {error && <p style={emptyStyle}>일정을 불러오지 못했습니다.</p>}
      {!error && schedules === null && <p style={emptyStyle}>불러오는 중…</p>}
      {!error && schedules !== null && items.length === 0 && <p style={emptyStyle}>오늘 등록된 일정이 없습니다.</p>}

      {items.length > 0 && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {items.map((s) => {
            const done = s.endHour <= now;
            const ongoing = s.startHour <= now && now < s.endHour;
            const open = openId === s.id;
            return (
              <li key={s.id}>
                {/* 누르면 세부 내용이 펼쳐진다 */}
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : s.id)}
                  aria-expanded={open}
                  className="today-card-item"
                  style={{
                    width: "100%",
                    display: "flex",
                    flexDirection: "column",
                    gap: 1,
                    padding: "8px 10px",
                    border: "none",
                    borderRadius: 8,
                    borderLeft: `3px solid ${SCHEDULE_TYPE_COLOR[s.type]}`,
                    backgroundColor: ongoing || open ? `color-mix(in srgb, ${SCHEDULE_TYPE_COLOR[s.type]} 14%, var(--color-surface))` : "transparent",
                    opacity: done && !open ? 0.55 : 1,
                    textAlign: "left",
                    cursor: "pointer",
                    font: "inherit",
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: "var(--color-text-muted)" }}>
                    {formatHourRange(s.startHour, s.endHour)}
                    <span style={{ marginLeft: 6, color: SCHEDULE_TYPE_COLOR[s.type] }}>{SCHEDULE_TYPE_LABEL[s.type]}</span>
                    {ongoing && <span style={{ marginLeft: 6, color: "var(--color-primary)" }}>진행 중</span>}
                  </span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "var(--color-text)", textDecoration: done ? "line-through" : "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: open ? "normal" : "nowrap" }}>
                    {s.title}
                  </span>
                  {ownerLabel(s, myUserId) && <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>{ownerLabel(s, myUserId)}</span>}
                  {open && (
                    <span style={{ marginTop: 4, fontSize: 13, lineHeight: 1.5, color: s.description ? "var(--color-text)" : "var(--color-text-muted)", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                      {s.description ?? "적힌 내용이 없습니다."}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <Link to="/intranet/schedule" style={{ display: "inline-block", marginTop: 12, fontSize: 13, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}>
        일정표 열기 ›
      </Link>
    </aside>
    </div>
  );
}

const emptyStyle = { margin: 0, fontSize: 13, color: "var(--color-text-muted)" } as const;
