import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useLocation } from "react-router-dom";
import { isEmployee } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { isIntranetPath } from "../../data/navMenus";
import chatIcon from "../../image/chatting_icon.webp";

const BUTTON_SIZE = 60;
const EDGE_GAP = 8;
const DEFAULT_TOP = 84;
const PANEL_GAP = 8;
const PANEL_MIN_HEIGHT = 180;
// 이보다 덜 움직였으면 드래그가 아니라 클릭으로 본다
const DRAG_THRESHOLD = 4;
const STORAGE_KEY = "intranetChatButtonTop";

// 버튼이 올라갈 수 있는 상한: 헤더 바로 아래. 헤더는 페이지와 함께 스크롤되는 일반 요소라
// 맨 위로 스크롤했을 때 겹치지 않도록 헤더 높이를 기준으로 잡는다. (헤더가 없으면 기본 위치)
function minTop(): number {
  const header = document.querySelector("header");
  return header ? header.getBoundingClientRect().height + EDGE_GAP : DEFAULT_TOP;
}

function clampTop(top: number): number {
  const min = minTop();
  const max = window.innerHeight - BUTTON_SIZE - EDGE_GAP;
  return Math.min(Math.max(top, min), Math.max(min, max));
}

function readSavedTop(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw === null ? NaN : Number(raw);
    return Number.isFinite(parsed) ? clampTop(parsed) : DEFAULT_TOP;
  } catch {
    return DEFAULT_TOP;
  }
}

// 인트라넷 오른쪽에 고정되는 사내 채팅 버튼. 직원·관리자에게만, 인트라넷 화면에서만 보인다.
// 위아래로 끌어서 원하는 높이에 둘 수 있고(가로는 오른쪽 고정), 그 높이는 브라우저에 기억된다.
// 아직 채팅 기능이 없어 누르면 안내 패널만 열린다. 채팅이 생기면 패널 내용을 교체한다.
export function IntranetChatButton() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  const [top, setTop] = useState(readSavedTop);
  const [dragging, setDragging] = useState(false);
  // 드래그 시작 시점의 포인터 y 와 버튼 top. moved 가 true 면 뒤따르는 click 은 무시한다.
  const dragRef = useRef<{ pointerId: number; startY: number; startTop: number; moved: boolean } | null>(null);

  // 창 크기가 줄어 버튼이 화면 밖으로 나가지 않게 한다
  useEffect(() => {
    function onResize() {
      setTop((current) => clampTop(current));
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  if (loading || !isEmployee(user) || !isIntranetPath(pathname)) return null;

  function onPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    dragRef.current = { pointerId: e.pointerId, startY: e.clientY, startTop: top, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const delta = e.clientY - drag.startY;
    if (!drag.moved && Math.abs(delta) < DRAG_THRESHOLD) return;
    if (!drag.moved) {
      drag.moved = true;
      setDragging(true);
    }
    setTop(clampTop(drag.startTop + delta));
  }

  function onPointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
    if (drag.moved) {
      try {
        localStorage.setItem(STORAGE_KEY, String(clampTop(drag.startTop + (e.clientY - drag.startY))));
      } catch {
        // 저장이 막힌 환경(시크릿 모드 등)에서는 다음 방문 때 기본 위치로 돌아갈 뿐이다
      }
    }
    // moved 판정은 click 핸들러가 읽어야 하므로 여기서는 지우지 않는다
  }

  function onClick() {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.moved) return; // 끌어다 놓은 것이지 누른 게 아니다
    setOpen((v) => !v);
  }

  // 패널은 버튼 바로 아래에, 아래 공간이 모자라면 버튼 위에 연다
  const panelBelow = top + BUTTON_SIZE + PANEL_GAP + PANEL_MIN_HEIGHT <= window.innerHeight;
  const panelStyle = panelBelow ? { top: top + BUTTON_SIZE + PANEL_GAP } : { bottom: window.innerHeight - top + PANEL_GAP };

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        aria-label={open ? "사내 채팅 닫기" : "사내 채팅 열기"}
        aria-expanded={open}
        title="사내 채팅 (위아래로 끌어서 옮길 수 있어요)"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          position: "fixed",
          top,
          right: 20,
          zIndex: 95,
          width: BUTTON_SIZE,
          height: BUTTON_SIZE,
          padding: 0,
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: hover || open || dragging ? "var(--color-surface)" : "color-mix(in srgb, var(--color-surface) 60%, transparent)",
          backdropFilter: "blur(6px)",
          WebkitBackdropFilter: "blur(6px)",
          border: "1px solid var(--color-border)",
          boxShadow: hover || dragging ? "0 10px 24px rgba(0, 0, 0, 0.18)" : "0 6px 16px rgba(0, 0, 0, 0.12)",
          transform: hover || dragging ? "scale(1.08)" : "scale(1)",
          transition: "transform 0.2s, box-shadow 0.2s, background-color 0.2s",
          cursor: dragging ? "grabbing" : "pointer",
          // 터치 기기에서 세로 드래그가 페이지 스크롤로 먹히지 않게 한다
          touchAction: "none",
          userSelect: "none",
        }}
      >
        <img src={chatIcon} alt="" width={40} height={40} style={{ display: "block" }} draggable={false} />
      </button>

      {open && (
        <section
          className="intranet-chat-panel"
          aria-label="사내 채팅"
          style={{
            position: "fixed",
            ...panelStyle,
            right: 20,
            zIndex: 95,
            width: 320,
            maxWidth: "calc(100vw - 40px)",
            borderRadius: 14,
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-surface)",
            boxShadow: "0 16px 40px rgba(0, 0, 0, 0.16)",
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", borderBottom: "1px solid var(--color-border)" }}>
            <strong style={{ fontSize: 14, color: "var(--color-text)" }}>사내 채팅</strong>
            <button type="button" onClick={() => setOpen(false)} aria-label="닫기" style={{ border: "none", background: "transparent", color: "var(--color-text-muted)", fontSize: 18, cursor: "pointer", lineHeight: 1 }}>
              ×
            </button>
          </div>
          <div style={{ padding: "28px 16px", textAlign: "center", color: "var(--color-text-muted)", fontSize: 13, lineHeight: 1.6 }}>
            사내 채팅은 준비 중입니다.
            <br />
            직원끼리 바로 대화할 수 있는 기능이 곧 추가됩니다.
          </div>
        </section>
      )}
    </>
  );
}
