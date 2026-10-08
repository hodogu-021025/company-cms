import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { onLeaveApprovalsChanged } from "../../api/leaves";
import { alertCountOf, fetchAlertSummary, onNotificationsChanged } from "../../api/notifications";
import { isEmployee } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { isIntranetPath } from "../../data/navMenus";
import { useLeftStackShown } from "../../lib/leftStack";
import { STREAM_FALLBACK_NOTIFICATION_REFRESH_MS, useStreamConnected } from "../../lib/useIntranetStream";
import { LineIcon } from "../LineIcon";
import { UnreadBadge } from "./IntranetChatPanel";
import { TodayStackCards } from "./TodayScheduleCard";

// 배지 수를 다시 묻는 간격 (알림 카드와 같다). 실시간 연결이 붙어 있으면 신호로 오므로 대비용으로만 읽는다
const REFRESH_MS = 30_000;
const PANEL_GAP = 10;

// 인트라넷 머리글의 알림 종. 왼쪽 카드 묶음(오늘 근무·알림·오늘 할 일)이 숨겨지는 좁은 화면(1560px 미만: 노트북·태블릿·휴대폰)에서만
// 보이고, 처리하거나 확인할 알림 수를 빨간 배지로 보여 준다. 누르면 같은 세 카드가 머리글 아래 패널로 펼쳐진다.
// (예전에는 좁은 화면에서 결재 요청·휴가 결과·정정 결과·자동 퇴근 처리 같은 알림을 볼 자리가 아예 없었다)
export function IntranetAlertsBell() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const stackShown = useLeftStackShown();
  const active = !loading && isEmployee(user) && isIntranetPath(pathname) && !stackShown;
  const [open, setOpen] = useState(false);
  // 패널은 종 바로 아래, 화면에 고정해 연다 (머리글은 페이지와 함께 스크롤되므로 열 때의 위치를 잰다)
  const [panelTop, setPanelTop] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const count = useAlertCount(active, pathname);

  // 화면을 옮기면(알림을 눌러 이동 등) 닫는다
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Esc, 바깥 클릭으로 닫는다
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  if (!active) return null;

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    setPanelTop((rect?.bottom ?? 64) + PANEL_GAP);
    setOpen(true);
  }

  const label = count > 0 ? `알림 ${count}건 열기` : "알림 열기";
  return (
    <div ref={rootRef} style={{ position: "relative", display: "flex", alignItems: "center" }}>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={open ? "알림 닫기" : label}
        aria-expanded={open}
        title="알림 · 오늘 근무 · 오늘 할 일"
        style={{
          position: "relative",
          background: "none",
          border: "none",
          borderRadius: 6,
          width: 32,
          height: 32,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          padding: 0,
          color: open ? "var(--color-primary)" : "var(--color-text)",
        }}
      >
        <LineIcon name="bell" size={22} />
        {count > 0 && !open && (
          <span style={{ position: "absolute", top: -4, right: -6 }} aria-hidden="true">
            <UnreadBadge count={count} />
          </span>
        )}
      </button>

      {open && (
        <section
          className="intranet-alerts-panel"
          aria-label="알림과 오늘 할 일"
          style={{
            position: "fixed",
            top: panelTop,
            right: 16,
            zIndex: 110,
            width: "min(380px, calc(100vw - 32px))",
            maxHeight: `calc(100vh - ${panelTop + 16}px)`,
            overflowY: "auto",
            padding: 12,
            borderRadius: 14,
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-bg)",
            boxShadow: "0 16px 40px rgba(0, 0, 0, 0.16)",
          }}
        >
          <div className="today-stack today-stack--panel">
            <TodayStackCards />
          </div>
        </section>
      )}
    </div>
  );
}

// 배지에 쓸 알림 수: 처리하거나 확인할 것(결정할 신청·결재·정정·검토할 지원서·안 읽은 알림)만 센다 (NotificationCard 와 같은 기준).
// 알림 카드와 같은 때(신호·간격·화면 이동)에 다시 읽는다
function useAlertCount(active: boolean, pathname: string): number {
  const [count, setCount] = useState(0);
  const [version, setVersion] = useState(0);
  const refreshMs = useStreamConnected() ? STREAM_FALLBACK_NOTIFICATION_REFRESH_MS : REFRESH_MS;
  useEffect(() => {
    if (!active) return;
    const bump = () => setVersion((v) => v + 1);
    const offApprovals = onLeaveApprovalsChanged(bump);
    const offNotifications = onNotificationsChanged(bump);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") bump();
    }, refreshMs);
    return () => {
      offApprovals();
      offNotifications();
      window.clearInterval(timer);
    };
  }, [active, refreshMs]);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    fetchAlertSummary()
      .then((summary) => !cancelled && setCount(alertCountOf(summary)))
      .catch(() => {
        // 배지는 부가 기능이라 못 읽어도 종은 그대로 열린다 (패널의 카드가 다시 시도한다)
      });
    return () => {
      cancelled = true;
    };
  }, [active, pathname, version]);
  return count;
}
