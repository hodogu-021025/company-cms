import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useLocation } from "react-router-dom";
import { fetchUnreadCounts, type UnreadCounts } from "../../api/messenger";
import { isAdmin, isEmployee, isManager } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { isIntranetPath } from "../../data/navMenus";
import chatIcon from "../../image/chatting_icon.webp";
import { useTheme } from "../../theme/ThemeContext";
import { usePoll } from "../../lib/usePoll";
import { STREAM_FALLBACK_CHAT_POLL_MS, useChatChanged, useIntranetStreamConnection, useStreamConnected } from "../../lib/useIntranetStream";
import { chatAlertSound } from "./chatAlertSound";
import { getChatSettings } from "./chatSettings";
import { prefetchRooms, resetChatCaches } from "./chatCache";
import { IntranetChatPanel, UnreadBadge } from "./IntranetChatPanel";

const BUTTON_SIZE = 60;
const NO_UNREAD: UnreadCounts = { messages: 0 };

function unreadLabel(unread: UnreadCounts): string {
  return unread.messages === 0 ? "사내 채팅 열기" : `사내 채팅 열기 (안 읽은 메시지 ${unread.messages}건)`;
}
const EDGE_GAP = 8;
const DEFAULT_TOP = 84;
// 이보다 좁은 창에서는 페이지 본문(최대 1080px + 여백)이 버튼 자리까지 오므로, 기본 위치를 오른쪽 아래로 내려
// 채용 관리의 필터처럼 페이지 우측 상단에 놓인 것들을 가리지 않게 한다. 끌어서 옮긴 높이는 그대로 기억된다
const NARROW_WIDTH = 1240;
const PANEL_GAP = 8;
const PANEL_HEIGHT = 480;
// 패널이 이 높이만큼도 들어가지 않으면 버튼 위로 연다
const PANEL_MIN_HEIGHT = 320;
// 패널을 닫아 둔 동안 안 읽은 메시지 수를 물어보는 간격. 서버 쪽이 SQL 한 번이라 짧게 잡아도 부담이 없다
const UNREAD_POLL_MS = 4000;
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

// 저장된 높이가 없을 때의 자리: 넓은 창은 헤더 바로 아래, 좁은 창은 오른쪽 아래
function defaultTop(): number {
  return window.innerWidth < NARROW_WIDTH ? clampTop(window.innerHeight - BUTTON_SIZE - EDGE_GAP) : DEFAULT_TOP;
}

function savedTop(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw === null ? NaN : Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function readSavedTop(): number {
  const saved = savedTop();
  return saved === null ? defaultTop() : clampTop(saved);
}

// 인트라넷 오른쪽에 고정되는 사내 채팅 버튼. 직원·관리자에게만, 인트라넷 화면에서만 보인다.
// 위아래로 끌어서 원하는 높이에 둘 수 있고(가로는 오른쪽 고정), 그 높이는 브라우저에 기억된다.
// 누르면 사내 채팅 패널(IntranetChatPanel)이 열리고, 닫혀 있는 동안은 안 읽은 메시지 수를 배지로 보여준다.
// 안 읽은 수가 늘어나면(새 메시지) 알림음을 울린다. 공지 알림은 채팅이 아니라 왼쪽 알림 카드로 간다
export function IntranetChatButton() {
  const { user, loading } = useAuth();
  const { theme } = useTheme();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  // 닫을 때 바로 없애지 않고 닫힘 애니메이션이 끝날 때까지 패널을 남겨 둔다
  const [closing, setClosing] = useState(false);
  // 안 읽은 메시지 수(버튼 배지). 닫혀 있을 때는 주기적으로 물어보고, 열려 있을 때는 패널이 알려 준다.
  const [unread, setUnread] = useState<UnreadCounts>(NO_UNREAD);
  const active = !loading && isEmployee(user) && isIntranetPath(pathname);
  // 다른 계정으로 바뀌면(로그아웃 후 다른 사람 로그인) 이전 사람의 방·메시지 캐시와 배지를 지운다.
  // 렌더 중에 비교해서 처리하면 effect 로 한 번 더 그리지 않아도 된다.
  const userId = user?.userId ?? null;
  const [seenUserId, setSeenUserId] = useState(userId);
  if (seenUserId !== userId) {
    setSeenUserId(userId);
    resetChatCaches();
    setUnread(NO_UNREAD);
    setOpen(false);
  }
  // 직전에 본 안 읽은 수. 메시지가 그때보다 늘어나면 알림음을 울린다.
  // 페이지를 막 열었을 때의 첫 값과 다른 계정으로 바뀐 뒤의 첫 값은 기준만 잡고 울리지 않는다.
  const lastUnreadRef = useRef<{ userId: number | null; counts: UnreadCounts } | null>(null);
  function applyUnread(counts: UnreadCounts) {
    const previous = lastUnreadRef.current;
    lastUnreadRef.current = { userId, counts };
    setUnread(counts);
    if (previous !== null && previous.userId === userId && counts.messages > previous.counts.messages) {
      // 설정에서 알림음을 껐으면 배지만 갱신한다
      const { sound, volume } = getChatSettings();
      if (sound) chatAlertSound.play(volume);
    }
  }
  // 인트라넷 화면에 직원이 있는 동안 이 탭의 실시간 연결을 연다 (버튼은 앱에 늘 붙어 있어 여기서 맡는다)
  useIntranetStreamConnection(active, userId);
  const connected = useStreamConnected();
  // 탭이 숨겨져 있으면 쉬고, 다시 보이면 바로 한 번 읽는다 (usePoll). 실시간 연결이 붙어 있으면 대비 간격으로만 읽는다
  const refreshUnread = usePoll(
    (isLatest) =>
      fetchUnreadCounts()
        .then((counts) => isLatest() && applyUnread(counts))
        .catch(() => {
          // 배지는 부가 기능이라 실패해도 버튼은 그대로 동작한다
        }),
    connected ? STREAM_FALLBACK_CHAT_POLL_MS : UNREAD_POLL_MS,
    active && !open,
  );
  // 채팅 신호가 오면 배지를 바로 다시 읽는다. 다른 창에서 일하는 중(숨긴 탭)에도 읽어 알림음을 낸다 (D15).
  // 패널이 열려 있으면 패널이 목록을 다시 읽어 알려 주므로, 숨긴 탭일 때만 배지를 직접 읽는다 (패널의 목록 읽기는 탭이 보일 때 한다)
  useChatChanged(() => {
    if (!open) {
      refreshUnread({ evenIfHidden: true });
    } else if (document.visibilityState === "hidden") {
      fetchUnreadCounts()
        .then(applyUnread)
        .catch(() => {
          // 다음 신호나 대비 폴링에서 다시 읽는다
        });
    }
  }, active);
  const [hover, setHover] = useState(false);
  const [top, setTop] = useState(readSavedTop);
  const [dragging, setDragging] = useState(false);
  // 드래그 시작 시점의 포인터 y 와 버튼 top. moved 가 true 면 뒤따르는 click 은 무시한다.
  const dragRef = useRef<{ pointerId: number; startY: number; startTop: number; moved: boolean } | null>(null);

  // 닫힘 애니메이션 이벤트가 오지 않는 환경(동작 줄이기 등)에서도 패널이 남지 않게 한다
  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => setClosing(false), 260);
    return () => window.clearTimeout(timer);
  }, [closing]);

  // 창 크기가 바뀌면: 옮긴 적이 없으면 창 폭에 맞는 기본 자리로, 옮겼으면 화면 밖으로 나가지 않게만
  useEffect(() => {
    function onResize() {
      setTop((current) => (savedTop() === null ? defaultTop() : clampTop(current)));
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  if (!active) return null;

  function onPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    // 터치 기기에는 hover 가 없으므로 누르는 순간에 미리 받는다 (click 보다 앞선다)
    if (!open) void prefetchRooms();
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
    if (open) {
      setOpen(false);
      setClosing(true);
    } else {
      setClosing(false);
      setOpen(true);
    }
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
        aria-label={open ? "사내 채팅 닫기" : unreadLabel(unread)}
        aria-expanded={open}
        title="사내 채팅 (위아래로 끌어서 옮길 수 있어요)"
        onMouseEnter={() => {
          setHover(true);
          // 누르기 전에 방 목록을 미리 받아 두어 패널이 바로 채워지게 한다
          void prefetchRooms();
        }}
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
        {/* 검은 선 아이콘이라 다크 모드에서는 색을 반전해 보이게 한다 (헤더 로고와 같은 방식) */}
        <img src={chatIcon} alt="" width={40} height={40} style={{ display: "block", filter: theme === "dark" ? "invert(1)" : "none" }} draggable={false} />
        {/* 오른쪽 위 파랑: 안 읽은 메시지 */}
        {unread.messages > 0 && !open && (
          <span style={{ position: "absolute", top: -2, right: -2 }} aria-label={`안 읽은 메시지 ${unread.messages}건`}>
            <UnreadBadge count={unread.messages} tone="primary" />
          </span>
        )}
      </button>

      {(open || closing) && (
        <section
          className={`intranet-chat-panel${closing ? " is-closing" : ""}`}
          aria-label="사내 채팅"
          aria-hidden={closing}
          onAnimationEnd={(e) => {
            if (closing && e.animationName === "intranet-chat-out") setClosing(false);
          }}
          style={{
            position: "fixed",
            ...panelStyle,
            right: 20,
            zIndex: 95,
            width: 360,
            maxWidth: "calc(100vw - 40px)",
            height: PANEL_HEIGHT,
            maxHeight: "calc(100vh - 40px)",
            display: "flex",
            flexDirection: "column",
            borderRadius: 14,
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-surface)",
            boxShadow: "0 16px 40px rgba(0, 0, 0, 0.16)",
            overflow: "hidden",
            pointerEvents: closing ? "none" : "auto",
          }}
        >
          <IntranetChatPanel onUnreadChange={applyUnread} admin={isAdmin(user)} announcer={isAdmin(user) || isManager(user)} />
        </section>
      )}
    </>
  );
}
