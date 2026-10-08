import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { holidayName, useHolidays } from "../../api/holidays";
import { isEmployee } from "../../api/types";
import { SCHEDULE_TYPE_COLOR, SCHEDULE_TYPE_LABEL, fetchSchedules, formatHourRange, onSchedulesChanged, ownerLabel, toDateKey, type Schedule } from "../../api/schedules";
import { useAuth } from "../../auth/AuthContext";
import { isIntranetPath } from "../../data/navMenus";
import { useHourTick } from "../../lib/useHourTick";
import { intranetContentLeft, stackFits, stackTopFor, stackWidthFor, useLeftStackShown } from "../../lib/leftStack";
import { EmptyStateCard } from "../EmptyStateCard";
import { LogoLoader } from "../LogoLoader";
import { NotificationCard } from "./NotificationCard";
import { WorkStatusCard } from "./WorkStatusCard";

// 인트라넷 모든 화면의 왼쪽 빈 공간에 고정되는 카드 묶음: "오늘 근무"(실시간 근무 상태), "알림"(휴가 승인 필요·승인 결과),
// "오늘 할 일"(오늘 일정) 순으로 세로로 쌓인다 (.today-stack).
// 넓은 화면(1560px 이상)에서만 보인다 — 그보다 좁으면 본문과 겹치므로 CSS 에서 숨기고, 대신 머리글의 알림 종(IntranetAlertsBell)을
// 눌러 같은 세 카드(TodayStackCards)를 펼쳐 본다.
// 너비는 본문 시작점까지 늘려 카드와 본문 사이에 빈 공간이 남지 않게 한다 (인트라넷 공통 본문 폭으로 계산해 화면을 옮겨도 그대로다).
export function TodayScheduleCard() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();

  // 1560px 미만이면 CSS 가 묶음을 숨긴다. 그때는 카드를 아예 그리지 않아 숨겨진 채로 일정·알림·근태를 읽지 않게 한다
  const shown = useLeftStackShown();
  const active = !loading && isEmployee(user) && isIntranetPath(pathname) && shown;

  // 카드 묶음의 너비는 인트라넷 공통 본문 폭의 시작점에(화면 너비로만 정해진다), 위 끝은 지금 페이지 본문 첫 줄(위 여백 안쪽)에 맞춘다.
  // 화면 크기가 바뀌거나, 스크롤하거나, 페이지를 옮겨 본문이 새로 그려질 때 다시 잰다.
  // 상태로 두면 잴 때마다 다시 그려지므로 DOM 스타일에 바로 쓴다.
  const stackRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const stack = stackRef.current;
    if (!active || !stack) return;
    const measure = () => {
      // 화면 너비를 아직 모르면(레이아웃 전) 재지 않는다 — 0 으로 계산하면 자리가 없다고 보고 묶음을 숨겨 버린다
      const viewport = document.documentElement.clientWidth;
      if (!viewport) return;
      const left = intranetContentLeft(viewport);
      const width = `${stackWidthFor(left)}px`;
      // 위 끝만 실제 본문으로 잰다. 본문이 아직 그려지지 않았으면(페이지를 옮기는 중) 지금 자리에 둔다
      const content = pageContent();
      const top = content ? `${stackTopFor(contentTopOf(content))}px` : stack.style.top;
      // 1560px 이상이어도 본문이 넓어 최소 너비로도 본문을 덮게 되면 숨긴다
      const visibility = stackFits(left) ? "" : "hidden";
      // 값이 그대로면 쓰지 않는다 (아래 감시가 자주 불러도 레이아웃을 다시 잡지 않게)
      if (stack.style.width !== width) stack.style.width = width;
      if (stack.style.top !== top) stack.style.top = top;
      if (stack.style.visibility !== visibility) stack.style.visibility = visibility;
    };
    // 한 프레임 안에 여러 번 바뀌어도 한 번만 잰다
    let frame = 0;
    const scheduleMeasure = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    measure();
    window.addEventListener("resize", measure);
    // 스크롤하면 본문 첫 줄이 움직이므로 위 끝을 다시 맞춘다 (헤더 아래로 올라가면 기본 위치)
    window.addEventListener("scroll", scheduleMeasure, { passive: true });
    // 지연 로딩되는 페이지는 본문이 나중에 붙는다. body 는 최소 높이(100vh)로 고정돼 있어 본문이 짧으면 크기가 변하지 않으므로
    // 크기 대신 요소가 붙거나 바뀌는 것을 보고 다시 잰다
    const observer = new MutationObserver(scheduleMeasure);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", scheduleMeasure);
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [active, pathname]);

  if (!active) return null;

  return (
    <div className="today-stack" ref={stackRef}>
      <TodayStackCards />
    </div>
  );
}

// 세 카드. 넓은 화면에서는 왼쪽 고정 묶음(위)에, 좁은 화면에서는 머리글 알림 종의 패널(IntranetAlertsBell)에 들어간다.
// 그리는 쪽이 직원·인트라넷 화면인지 확인한 뒤 붙인다 (카드들은 붙는 순간 서버를 읽는다)
export function TodayStackCards() {
  return (
    <>
      <WorkStatusCard />
      <NotificationCard />
      <TodayAgendaCard />
    </>
  );
}

// "오늘 할 일": 오늘 일정을 시간순으로 보여주고 일정 페이지로 이어진다
export function TodayAgendaCard() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [schedules, setSchedules] = useState<Schedule[] | null>(null);
  const [error, setError] = useState(false);
  // 눌러서 펼친 일정(세부 내용 표시)
  const [openId, setOpenId] = useState<number | null>(null);

  // 정각마다 다시 그려 "진행 중/지남" 표시를 옮기고, 자정이 지나면 오늘 날짜(와 읽는 일정)도 바뀐다
  const today = new Date(useHourTick());
  const todayKey = toDateKey(today);
  // 오늘이 공휴일이면 카드 제목 옆에 이름을 띄운다 (인트라넷 어느 화면에서나 보인다)
  useHolidays([today.getFullYear()]);
  const todayHoliday = holidayName(todayKey);
  const myUserId = user?.userId ?? null;

  // 일정 페이지에서 일정을 추가·수정·삭제하면 바로 알림이 와서 값이 올라가고, 아래 effect 가 다시 읽는다
  const [version, setVersion] = useState(0);
  useEffect(() => onSchedulesChanged(() => setVersion((v) => v + 1)), []);

  // 인트라넷 화면 사이를 오갈 때마다, 그리고 일정이 바뀔 때마다 다시 읽는다
  useEffect(() => {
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
  }, [todayKey, pathname, version]);

  const now = today.getHours();
  const items = schedules ?? [];
  const label = `${today.getMonth() + 1}월 ${today.getDate()}일 (${["일", "월", "화", "수", "목", "금", "토"][today.getDay()]})`;

  return (
    <aside className="today-card" aria-label="오늘 할 일">
      {/* 머리: 오늘 날짜가 곧 제목 (공휴일이면 이름도), 오른쪽에 일정표 링크. 카드 이름은 aria-label 로만 남긴다 */}
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
        <strong style={{ fontSize: 15, color: "var(--color-text)" }}>
          {label}
          {todayHoliday && <span style={{ marginLeft: 6, fontSize: 12, fontWeight: 700, color: "var(--color-danger)" }}>{todayHoliday}</span>}
        </strong>
        <Link to="/intranet/schedule" style={{ flexShrink: 0, fontSize: 12, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}>
          일정표 ›
        </Link>
      </div>

      {error && <p style={emptyStyle}>일정을 불러오지 못했습니다.</p>}
      {!error && schedules === null && <LogoLoader size={20} label="일정 불러오는 중" style={{ padding: "6px 0" }} />}
      {!error && schedules !== null && items.length === 0 && <EmptyStateCard compact>오늘 등록된 일정이 없습니다.</EmptyStateCard>}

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
    </aside>
  );
}

const emptyStyle = { margin: 0, fontSize: 13, color: "var(--color-text-muted)" } as const;

// 페이지 본문 컨테이너: 사이트 헤더(<header>, 앱에 하나뿐) 뒤의 형제 중 고정·절대 위치가 아니고 너비가 있는 첫 요소.
// 헤더 드롭다운 패널처럼 떠 있는 요소는 건너뛴다. 헤더가 아직 없으면(페이지 로딩 중) null → 너비를 그대로 둔다.
function pageContent(): HTMLElement | null {
  let el = document.querySelector("header")?.nextElementSibling ?? null;
  while (el) {
    // 헤더 아래 세부 메뉴 띠(data-subnav)는 화면 폭 전체라 본문이 아니다
    if (el instanceof HTMLElement && el.dataset.subnav === undefined) {
      const position = getComputedStyle(el).position;
      if (position !== "fixed" && position !== "absolute" && el.getBoundingClientRect().width > 0) return el;
    }
    el = el.nextElementSibling;
  }
  return null;
}

// 본문 첫 줄(첫 카드)의 y 좌표, 화면 기준. 위 여백은 뺀다
function contentTopOf(el: HTMLElement): number {
  return el.getBoundingClientRect().top + (Number.parseFloat(getComputedStyle(el).paddingTop) || 0);
}
