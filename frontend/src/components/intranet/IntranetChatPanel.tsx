import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { createPortal } from "react-dom";
import botAvatar from "../../image/bot_avatar.webp";

import { ApiError, downloadFile, fetchBlob } from "../../api/client";
import { formatBytes } from "../../lib/format";
import { LinkifiedText } from "../LinkifiedText";
import { usePoll } from "../../lib/usePoll";
import { STREAM_FALLBACK_CHAT_POLL_MS, useChatChanged, useIntranetStreamStatus } from "../../lib/useIntranetStream";
import { announceNotificationsChanged } from "../../api/notifications";
import { LogoLoader } from "../LogoLoader";
import { ChatIcon } from "./ChatIcon";
import { getCachedChatUsers, getCachedMessages, getCachedRooms, loadChatUsers, loadRooms, setCachedMessages, setCachedRooms } from "./chatCache";
import { chatAlertSound } from "./chatAlertSound";
import { getChatSettings, setChatSettings, type ChatSettings } from "./chatSettings";
import {
  fetchMessages,
  fetchOlderMessages,
  OLDER_PAGE,
  formatMessageTime,
  formatPresence,
  matchesName,
  openDirectRoom,
  reconcileMessages,
  sameMessages,
  sameRooms,
  setRoomPinned,
  sendAttachment,
  sendMessage,
  searchMessages,
  sortChatUsers,
  unreadCountsOf,
  attachmentCaption,
  canEditMessage,
  deleteMessage,
  editMessage,
  isImageAttachment,
  type ChatAttachment,
  type ChatMessage,
  type ChatRoomSummary,
  type ReplyPreview,
  type ChatUser,
  type UnreadCounts,
} from "../../api/messenger";

// 첨부 정책은 게시글·문의와 같다 (서버 AttachmentPolicy 가 최종 확인)
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const ATTACHMENT_ACCEPT = ".pdf,.docx,.xlsx,.zip,.png,.jpg,.jpeg";

// 방 목록·방 안 화면을 몇 초마다 새로 읽는 간격. 테스트에서는 크게 줘서 끈다.
const DEFAULT_ROOMS_POLL_MS = 5000;
const DEFAULT_MESSAGES_POLL_MS = 3000;
// 방 안에 있는 동안 다른 방의 안 읽은 수를 확인하는 간격 (실시간 연결이 끊겼을 때만. 붙어 있으면 신호로 바로 읽는다)
const IN_ROOM_ROOMS_POLL_MS = 15000;

const mutedText: CSSProperties = { fontSize: 12, color: "var(--color-text-muted)" };
const iconButton: CSSProperties = { border: "none", background: "transparent", color: "var(--color-text-muted)", fontSize: 18, cursor: "pointer", lineHeight: 1, padding: 4 };
const searchInput: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "7px 10px",
  fontSize: 13,
  borderRadius: 8,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-bg)",
  color: "var(--color-text)",
  fontFamily: "inherit",
};
const listButton: CSSProperties = {
  width: "100%",
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "10px 14px",
  border: "none",
  borderBottom: "1px solid var(--color-border)",
  background: "transparent",
  color: "var(--color-text)",
  textAlign: "left",
  cursor: "pointer",
  fontFamily: "inherit",
};

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

function initials(name: string) {
  return name.trim().slice(0, 1) || "?";
}

// 사내 채팅 패널. 왼쪽 목록에서 방을 고르면 그 방의 대화가 열린다. 공지 방 하나, 동료와의 1:1 방, STAR Bot 알림 방을 쓴다.
export function IntranetChatPanel({
  roomsPollMs = DEFAULT_ROOMS_POLL_MS,
  messagesPollMs = DEFAULT_MESSAGES_POLL_MS,
  onUnreadChange,
  admin = false,
  announcer = admin,
}: {
  roomsPollMs?: number;
  messagesPollMs?: number;
  // 관리자: 모든 메시지를 지울 수 있다. announcer(관리자·팀장): 공지 방에 글을 쓸 수 있다. 봇 방에는 아무도 쓸 수 없다 (서버도 같은 규칙으로 거절한다)
  admin?: boolean;
  announcer?: boolean;
  // 방 목록을 읽을 때마다 안 읽은 수(일반/공지)를 알려 준다 (버튼 배지용)
  onUnreadChange?: (counts: UnreadCounts) => void;
}) {
  // 지난번에 본 목록이 있으면 그걸로 시작하고(로딩 아이콘 없이) 아래 effect 가 서버 값으로 바꾼다
  const [rooms, setRooms] = useState<ChatRoomSummary[] | null>(getCachedRooms);
  const [error, setError] = useState<string | null>(null);
  const [openRoom, setOpenRoom] = useState<ChatRoomSummary | null>(null);
  const [picking, setPicking] = useState(false);
  // 오른쪽 위 설정(톱니) 버튼으로 여닫는 설정 상자
  const [settingsOpen, setSettingsOpen] = useState(false);
  // 닫을 때 바로 없애지 않고 접히는 애니메이션이 끝날 때까지 남겨 둔다
  const [settingsClosing, setSettingsClosing] = useState(false);
  useEffect(() => {
    if (!settingsClosing) return;
    const timer = window.setTimeout(() => setSettingsClosing(false), 260);
    return () => window.clearTimeout(timer);
  }, [settingsClosing]);
  function toggleSettings() {
    if (settingsOpen) {
      setSettingsOpen(false);
      setSettingsClosing(true);
    } else {
      setSettingsClosing(false);
      setSettingsOpen(true);
    }
  }
  const [settings, setSettings] = useState<ChatSettings>(getChatSettings);
  function updateSettings(patch: Partial<ChatSettings>) {
    setSettings(setChatSettings(patch));
  }
  // 대화방 우클릭 메뉴(상단 고정 / 고정 해제)
  const [roomMenu, setRoomMenu] = useState<{ room: ChatRoomSummary; x: number; y: number } | null>(null);
  // 고정은 서버에 저장한다. 화면은 먼저 바꾸고(고정 여부만), 서버가 정렬한 목록으로 바로 다시 맞춘다
  async function togglePin(room: ChatRoomSummary) {
    const next = !room.pinned;
    setRooms((current) => (current ?? []).map((r) => (r.id === room.id ? { ...r, pinned: next } : r)));
    try {
      await setRoomPinned(room.id, next);
      const latest = await loadRooms();
      setRooms(latest);
      setCachedRooms(latest);
    } catch (err) {
      setError(errorMessage(err, next ? "상단 고정하지 못했습니다." : "고정을 해제하지 못했습니다."));
      setRooms((current) => (current ?? []).map((r) => (r.id === room.id ? { ...r, pinned: !next } : r)));
    }
  }
  const [users, setUsers] = useState<ChatUser[] | null>(null);
  // 이름 검색어. 목록 ↔ 새 대화를 오갈 때 비운다
  const [query, setQuery] = useState("");
  // 안 읽은 총합은 바뀌었을 때만 버튼에 알린다 (폴링마다 부모가 다시 그리지 않게)
  const onUnreadRef = useRef(onUnreadChange);
  useEffect(() => {
    onUnreadRef.current = onUnreadChange;
  });
  const lastUnreadRef = useRef<UnreadCounts | null>(null);

  // 실시간 연결이 붙어 있으면 폴링은 대비 간격으로만 하고, 채팅 신호가 올 때 바로 다시 읽는다
  const streamStatus = useIntranetStreamStatus();
  const connected = streamStatus === "open";

  // 방 목록은 방 안에 있을 때도 읽는다: 다른 방에 새 메시지가 오면 버튼 배지·알림음과 뒤로 가기 버튼의 숫자로 알린다.
  // 방 안에서는 목록 화면보다 길게 쉬고(실시간 연결이 붙어 있으면 신호로 바로 읽는다), 보고 있는 방은 읽는 중이라 세지 않는다
  const openRoomId = openRoom?.id ?? null;
  const refreshRooms = usePoll(
    (isLatest) =>
      loadRooms()
        .then((list) => {
          // 늦게 도착한 옛 응답은 캐시에도 화면에도 반영하지 않는다
          if (!isLatest()) return;
          setCachedRooms(list);
          setRooms((current) => (current !== null && sameRooms(current, list) ? current : list));
          setError(null);
          const unread = unreadCountsOf(openRoomId === null ? list : list.filter((r) => r.id !== openRoomId));
          const previous = lastUnreadRef.current;
          if (!previous || previous.messages !== unread.messages) {
            lastUnreadRef.current = unread;
            onUnreadRef.current?.(unread);
          }
        })
        .catch((err) => isLatest() && setError(errorMessage(err, "대화 목록을 불러오지 못했습니다."))),
    connected ? Math.max(roomsPollMs, STREAM_FALLBACK_CHAT_POLL_MS) : openRoom === null ? roomsPollMs : Math.max(roomsPollMs, IN_ROOM_ROOMS_POLL_MS),
  );
  // 어느 방이든 바뀌면 목록(마지막 메시지·안 읽은 수)을 다시 읽는다. 보고 있는 방만 바뀐 신호는 그 방이 메시지를 다시 읽으므로 건너뛴다.
  // 숨긴 탭이면 건너뛰었다가 다시 보일 때 읽는다 (그동안의 알림음은 버튼이 맡는다)
  useChatChanged((roomIds) => {
    if (openRoomId !== null && roomIds.length > 0 && roomIds.every((id) => id === openRoomId)) return;
    refreshRooms();
  });
  // 뒤로 가기 버튼에 붙이는 다른 방의 안 읽은 수
  const otherUnread = openRoomId === null ? 0 : (rooms ?? []).filter((r) => r.id !== openRoomId).reduce((sum, r) => sum + r.unreadCount, 0);

  // 직원 목록은 "+ 새 대화"에 마우스를 올릴 때 미리 받아 두어 눌렀을 때 바로 보인다
  function preloadUsers() {
    loadChatUsers()
      .then(setUsers)
      .catch(() => {
        // 눌렀을 때 다시 시도한다
      });
  }

  async function startPicking() {
    setPicking(true);
    setQuery("");
    // 최근에 받아 둔 목록이 있으면 먼저 보여주고, 오래됐으면 loadChatUsers 가 새로 받아 온다
    setUsers(getCachedChatUsers());
    try {
      setUsers(await loadChatUsers());
    } catch (err) {
      setError(errorMessage(err, "직원 목록을 불러오지 못했습니다."));
    }
  }

  // 두 사람을 연달아 눌러 방이 두 개 열리지 않도록, 방을 여는 동안은 다른 선택을 받지 않는다
  const openingRef = useRef(false);
  async function pickUser(user: ChatUser) {
    if (openingRef.current) return;
    openingRef.current = true;
    try {
      const room = await openDirectRoom(user.id);
      setPicking(false);
      setOpenRoom(room);
    } catch (err) {
      setError(errorMessage(err, "대화방을 열지 못했습니다."));
    } finally {
      openingRef.current = false;
    }
  }

  // 검색어로 거른 목록. 순서(공지 방 → 고정한 방 → 최근 대화 순)는 서버가 정해 준다.
  // 동료는 최근 접속 순으로 놓는다 (온라인 → 최근 접속 → 기록 없음)
  const visibleRooms = (rooms ?? []).filter((room) => matchesName(query, room.name));
  const visibleUsers = sortChatUsers(users ?? []).filter((user) => matchesName(query, user.fullName, user.department));

  if (openRoom) {
    return (
      // key 로 방마다 새 인스턴스를 쓴다: 다른 방으로 바뀔 때 이전 방의 메시지·스크롤·폴링이 섞이지 않게
      <RoomView
        key={openRoom.id}
        room={openRoom}
        pollMs={connected ? Math.max(messagesPollMs, STREAM_FALLBACK_CHAT_POLL_MS) : messagesPollMs}
        canWrite={(openRoom.type !== "COMPANY" || announcer) && !openRoom.bot}
        admin={admin}
        otherUnread={otherUnread}
        // 목록으로 돌아가면 방금 읽은 방의 숫자가 빠지도록 목록을 바로 다시 읽는다
        onBack={() => {
          setOpenRoom(null);
          refreshRooms();
        }}
      />
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      {/* 머리글: 목록에서는 왼쪽에 "+ 새 대화" 버튼만, 동료 고르기에서는 제목과 "목록으로" */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", borderBottom: "1px solid var(--color-border)", minHeight: 48 }}>
        {picking ? (
          <>
            <strong style={{ fontSize: 14, color: "var(--color-text)" }}>새 대화</strong>
            <button
              type="button"
              onClick={() => {
                setPicking(false);
                setQuery("");
              }}
              style={{ ...iconButton, fontSize: 13 }}
            >
              목록으로
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => void startPicking()}
              onMouseEnter={preloadUsers}
              className="outline-primary-button"
              style={{
                padding: "6px 12px",
                fontSize: 13,
                fontWeight: 600,
                borderRadius: 8,
                border: "1px solid var(--color-primary)",
                backgroundColor: "transparent",
                color: "var(--color-primary)",
                cursor: "pointer",
              }}
            >
              + 새 대화
            </button>
            <button
              type="button"
              onClick={toggleSettings}
              aria-label={settingsOpen ? "채팅 설정 닫기" : "채팅 설정"}
              aria-expanded={settingsOpen}
              title="채팅 설정"
              className="chat-settings-button"
              style={{ ...iconButton, display: "flex", color: settingsOpen ? "var(--color-primary)" : "var(--color-text-muted)" }}
            >
              <ChatIcon name="setting" size={18} />
            </button>
          </>
        )}
      </div>
      {!picking && (settingsOpen || settingsClosing) && (
        <div
          className={`chat-settings${settingsClosing ? " is-closing" : ""}`}
          onAnimationEnd={(e) => {
            if (settingsClosing && e.animationName === "chat-settings-out") setSettingsClosing(false);
          }}
          style={{ borderBottom: "1px solid var(--color-border)", backgroundColor: "var(--color-button-bg)", pointerEvents: settingsClosing ? "none" : "auto" }}
        >
          {/* 한 줄: 이름 · 켜기/끄기 토글 · 소리 크기 슬라이더. 세 요소의 높이(22px)와 세로 중심을 맞춘다 */}
          <div className={`chat-settings-row${settings.sound ? "" : " is-disabled"}`}>
            <label className="chat-settings-name" htmlFor="chat-sound-toggle">새 메시지 알림음</label>
            <span className="chat-toggle">
              <input
                id="chat-sound-toggle"
                type="checkbox"
                checked={settings.sound}
                onChange={(e) => updateSettings({ sound: e.target.checked })}
              />
              <span className="chat-toggle-track" aria-hidden="true">
                <span className="chat-toggle-knob" />
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(settings.volume * 100)}
              disabled={!settings.sound}
              onChange={(e) => updateSettings({ volume: Number(e.target.value) / 100 })}
              // 바에서 손을 떼면 그 크기로 한 번 들려준다
              onMouseUp={() => settings.sound && chatAlertSound.play(getChatSettings().volume)}
              onTouchEnd={() => settings.sound && chatAlertSound.play(getChatSettings().volume)}
              aria-label="알림음 소리 크기"
              title={`알림음 소리 크기 ${Math.round(settings.volume * 100)}%`}
              className="chat-volume-slider"
            />
          </div>
        </div>
      )}
      {error && <p style={{ margin: 0, padding: "8px 14px", fontSize: 12, color: "var(--color-danger)" }}>{error}</p>}
      {/* 같은 계정으로 탭을 너무 많이 열어 서버가 이 탭의 실시간 연결을 닫았다. 채팅은 몇 초 간격 확인으로 계속 된다 */}
      {streamStatus === "limited" && (
        <p role="status" style={{ margin: 0, padding: "6px 14px", fontSize: 12, color: "var(--color-text-muted)", borderBottom: "1px solid var(--color-border)" }}>
          다른 탭이 많이 열려 있어 이 탭의 실시간 알림을 멈췄습니다. 새 메시지는 몇 초마다 확인합니다.
        </p>
      )}
      <div style={{ padding: "8px 12px", borderBottom: "1px solid var(--color-border)" }}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={picking ? "이름·부서 검색" : "이름 검색"}
          aria-label={picking ? "동료 검색" : "대화방 검색"}
          style={searchInput}
        />
      </div>

      <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
        {picking ? (
          users === null ? (
            <LogoLoader size={28} style={{ padding: "28px 0" }} />
          ) : users.length === 0 ? (
            <p style={{ ...mutedText, padding: 14 }}>대화할 수 있는 동료가 없습니다.</p>
          ) : visibleUsers.length === 0 ? (
            <p style={{ ...mutedText, padding: 14 }}>"{query.trim()}"에 맞는 동료가 없습니다.</p>
          ) : (
            visibleUsers.map((user) => (
              <button key={user.id} type="button" onClick={() => void pickUser(user)} style={listButton} aria-label={`${user.fullName}와 대화`}>
                <Avatar name={user.fullName} online={user.online} />
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{user.fullName}</span>
                    {user.department && <span style={mutedText}>{user.department}</span>}
                  </span>
                  <PresenceText online={user.online} lastSeenAt={user.lastSeenAt} />
                </span>
              </button>
            ))
          )
        ) : rooms === null ? (
          <LogoLoader size={28} style={{ padding: "28px 0" }} />
        ) : visibleRooms.length === 0 ? (
          <p style={{ ...mutedText, padding: 14 }}>"{query.trim()}"에 맞는 대화방이 없습니다.</p>
        ) : (
          visibleRooms.map((room) => {
            // 공지 방과 STAR Bot 방은 늘 위에 있어 고정할 필요가 없다
            const pinnable = room.type !== "COMPANY" && !room.bot;
            return (
            <div key={room.id} className="chat-room-row" style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => setOpenRoom(room)}
              onContextMenu={(e) => {
                if (!pinnable) return;
                e.preventDefault();
                setRoomMenu({ room, x: e.clientX, y: e.clientY });
              }}
              style={pinnable ? { ...listButton, paddingRight: 40 } : listButton}
              aria-label={`${room.name} 대화방 열기`}
            >
              <Avatar name={room.type === "COMPANY" ? "공" : room.name} highlight={room.type === "COMPANY"} bot={room.bot} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}>
                    <span style={{ fontSize: 14, fontWeight: room.unreadCount > 0 ? 700 : 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{room.name}</span>
                    {room.pinned && <ChatIcon name="pin" size={12} label="상단 고정됨" style={{ color: "var(--color-text-muted)" }} />}
                  </span>
                  {room.lastMessageAt && <span style={{ ...mutedText, flexShrink: 0 }}>{formatMessageTime(room.lastMessageAt)}</span>}
                </span>
                <span style={{ ...mutedText, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {room.lastMessage ? (
                    <>
                      {room.type === "COMPANY" ? `${room.lastSenderName}: ` : ""}
                      <AttachAwareText text={room.lastMessage} />
                    </>
                  ) : (
                    "아직 대화가 없습니다"
                  )}
                </span>
              </span>
              {room.unreadCount > 0 && <UnreadBadge count={room.unreadCount} />}
            </button>
            {/* 우클릭이 없는 키보드·터치에서도 상단 고정을 할 수 있게 메뉴 버튼을 둔다 (줄에 커서·포커스가 오면 보이고, 터치 기기는 늘 보인다) */}
            {pinnable && (
              <button
                type="button"
                className="chat-message-more chat-room-more"
                aria-label={`${room.name} 대화방 메뉴 열기`}
                aria-haspopup="menu"
                aria-expanded={roomMenu?.room.id === room.id}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  if (roomMenu?.room.id === room.id) {
                    setRoomMenu(null);
                    return;
                  }
                  const rect = e.currentTarget.getBoundingClientRect();
                  setRoomMenu({ room, x: rect.right - 140, y: rect.bottom + 4 });
                }}
              >
                ⋯
              </button>
            )}
            </div>
            );
          })
        )}
      </div>

      {roomMenu && (
        <ContextMenu
          label={`${roomMenu.room.name} 대화방 메뉴`}
          x={roomMenu.x}
          y={roomMenu.y}
          onClose={() => setRoomMenu(null)}
          items={[{ label: roomMenu.room.pinned ? "고정 해제" : "상단 고정", onSelect: () => void togglePin(roomMenu.room) }]}
        />
      )}
    </div>
  );
}

// 우클릭(또는 ⋯ 버튼)으로 여는 작은 메뉴. 다른 곳을 누르거나 Esc 로 닫힌다.
// 패널은 열림 애니메이션의 transform 을 유지해서 그 안의 fixed 요소는 패널 기준으로 놓이고 overflow 에 잘린다.
// 그래서 메뉴는 body 로 빼서 화면 기준 좌표에 그린다.
function ContextMenu({ label, x, y, items, onClose }: { label: string; x: number; y: number; items: { label: string; onSelect: () => void; danger?: boolean }[]; onClose: () => void }) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("pointerdown", onClose);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onClose);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return createPortal(
    <div
      role="menu"
      aria-label={label}
      className="chat-room-menu"
      // 메뉴 안을 누르는 것은 바깥 클릭으로 닫히지 않게 한다
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        left: Math.min(x, window.innerWidth - 160),
        top: Math.min(y, window.innerHeight - 40 * items.length - 20),
        zIndex: 97,
        minWidth: 140,
        padding: 4,
        borderRadius: 10,
        border: "1px solid var(--color-border)",
        backgroundColor: "var(--color-surface)",
        boxShadow: "0 10px 28px rgba(0, 0, 0, 0.18)",
      }}
    >
      {items.map((item, index) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          autoFocus={index === 0}
          onClick={() => {
            onClose();
            item.onSelect();
          }}
          className="chat-room-menu-item"
          style={item.danger ? { color: "var(--color-danger)" } : undefined}
        >
          {item.label}
        </button>
      ))}
    </div>,
    document.body,
  );
}


function RoomView({
  room,
  pollMs,
  canWrite,
  admin,
  otherUnread,
  onBack,
}: {
  room: ChatRoomSummary;
  pollMs: number;
  canWrite: boolean;
  admin: boolean;
  // 다른 방의 안 읽은 메시지 수 (뒤로 가기 버튼 옆에 보인다)
  otherUnread: number;
  onBack: () => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(() => getCachedMessages(room.id));
  const [draft, setDraft] = useState("");
  // 보내기 전에 골라 둔 파일 하나 (칩으로 보여주고 × 로 뺄 수 있다)
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 내 메시지의 우클릭/⋯ 메뉴와, 고치는 중인 메시지(본문 입력 상태)
  const [messageMenu, setMessageMenu] = useState<{ message: ChatMessage; x: number; y: number } | null>(null);
  const [editing, setEditing] = useState<{ id: number; draft: string; saving: boolean } | null>(null);
  // 답장할 상대 메시지 (입력창 위에 원본 요약을 보여주고 × 로 뺀다)
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  // 방 안 검색(돋보기): 단어로 찾은 결과를 누르면 그 메시지로 옮겨 간다
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ChatMessage[] | null>(null);
  const [searching, setSearching] = useState(false);
  // 검색 결과·답장 원본으로 옮겨 갔을 때 잠깐 밝힐 메시지. 아직 화면에 없는(더 오래된) 메시지면 받아 온 뒤 옮긴다
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const pendingJumpRef = useRef<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 사용자가 옛 메시지를 읽으려고 위로 올려 둔 상태인지 (그때는 새 메시지가 와도 아래로 끌어내리지 않는다)
  const nearBottomRef = useRef(true);
  // 맨 위로 올리면 이전 메시지를 한 페이지 더 받는다. 한 페이지보다 적게 오면 더 오래된 것이 없다
  const [loadingOlder, setLoadingOlder] = useState(false);
  const loadingOlderRef = useRef(false);
  const olderExhaustedRef = useRef(false);
  // 앞에 붙인 뒤에도 보던 자리가 그대로이도록, 붙이기 전 목록 높이와 위치를 기억한다
  const keepScrollRef = useRef<{ height: number; top: number } | null>(null);
  const lastMessageIdRef = useRef<number | null>(null);
  const loadedOnceRef = useRef(false);
  const backHintId = useId();

  // 보낸 메시지를 목록 끝에 바로 붙인다 (다음 폴링이 서버 상태로 다시 맞춘다)
  const append = useCallback(
    (incoming: ChatMessage[]) => {
      if (incoming.length === 0) return;
      setMessages((current) => {
        const known = new Set((current ?? []).map((m) => m.id));
        const fresh = incoming.filter((m) => !known.has(m.id));
        if (fresh.length === 0) return current;
        const next = [...(current ?? []), ...fresh];
        setCachedMessages(room.id, next);
        return next;
      });
    },
    [room.id],
  );

  // 폴링은 매번 최근 메시지 창을 통째로 받아 화면과 겹쳐 맞춘다. 새 메시지만 받으면 수정·삭제처럼
  // 이미 있던 메시지가 바뀌거나 사라진 것을 알 수 없기 때문이다. 내용이 같으면 상태를 바꾸지 않아 다시 그리지 않는다.
  // 바뀐 게 없으면 서버가 304 로 답해 본문이 오지 않는다(null) — 그때는 아무것도 하지 않는다.
  const refreshMessages = usePoll(
    (isLatest) =>
      fetchMessages(room.id)
        .then((latest) => {
          if (!isLatest()) return;
          const first = !loadedOnceRef.current;
          loadedOnceRef.current = true;
          setError(null);
          if (latest === null) return;
          // STAR Bot 방(휴가 알림)을 읽으면 서버가 알림 카드의 휴가 알림도 읽음 처리한다. 카드가 바로 다시 읽도록 알린다
          if (room.bot) announceNotificationsChanged();
          setMessages((current) => {
            // 방을 연 뒤 첫 응답은 서버 창을 그대로 믿는다(캐시에만 남아 있던, 서버에서 지워진 옛 메시지를 털어낸다).
            // 그 뒤로는 화면과 겹쳐 맞춰 스크롤 위치와 오래된 메시지를 유지한다.
            const next = current === null || first ? (current !== null && sameMessages(current, latest) ? current : latest) : reconcileMessages(current, latest);
            if (next !== current) setCachedMessages(room.id, next);
            // 화면이 최근 창으로 바뀌어 앞쪽 메시지가 빠졌으면, 위로 올릴 때 이전 메시지를 다시 받게 한다
            if (current !== null && current.length > 0 && next.length > 0 && next[0].id > current[0].id) olderExhaustedRef.current = false;
            return next;
          });
        })
        .catch((err) => {
          // 처음 열 때만 오류를 보여주고, 폴링 중 잠깐의 네트워크 문제는 다음 폴링에서 회복된다
          if (!loadedOnceRef.current && isLatest()) setError(errorMessage(err, "메시지를 불러오지 못했습니다."));
        }),
    pollMs,
  );
  // 이 방이 바뀌었다는 신호면 메시지를 바로 다시 읽는다. 방 번호가 없는 신호(재연결 뒤 전체 재조회, 상단 고정 등)에도
  // 읽는다 — 끊겨 있던 동안 이 방에 온 메시지를 메우기 위해서다. 바뀐 게 없으면 304 라 싸다
  useChatChanged((roomIds) => {
    if (roomIds.length === 0 || roomIds.includes(room.id)) refreshMessages();
  });

  useEffect(() => {
    inputRef.current?.focus();
  }, [room.id]);

  // 처음 열 때와 새 메시지가 끝에 붙었을 때만 맨 아래로 (위로 올려서 읽는 중이면 그대로 둔다)
  useEffect(() => {
    const list = listRef.current;
    if (!list || messages === null) return;
    const lastId = messages.length > 0 ? messages[messages.length - 1].id : null;
    const firstRender = lastMessageIdRef.current === null;
    if (lastId !== lastMessageIdRef.current) {
      lastMessageIdRef.current = lastId;
      if (firstRender || nearBottomRef.current) list.scrollTop = list.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    olderExhaustedRef.current = false;
    setReplyTarget(null);
    setSearchOpen(false);
    setSearchQuery("");
    setSearchResults(null);
    setHighlightId(null);
    pendingJumpRef.current = null;
  }, [room.id]);

  // 옮겨 갈 메시지가 방금 목록에 붙었으면(이전 페이지를 받아서) 그 줄로 스크롤한다
  useEffect(() => {
    if (pendingJumpRef.current !== null && scrollToMessage(pendingJumpRef.current)) pendingJumpRef.current = null;
  }, [messages]);

  // 강조는 잠깐만
  useEffect(() => {
    if (highlightId === null) return;
    const timer = setTimeout(() => setHighlightId(null), 1600);
    return () => clearTimeout(timer);
  }, [highlightId]);

  // 이전 메시지를 앞에 붙이면 브라우저는 scrollTop 숫자를 그대로 두어 내용이 아래로 밀린다. 늘어난 높이만큼 되돌린다
  useLayoutEffect(() => {
    const keep = keepScrollRef.current;
    const list = listRef.current;
    if (!keep || !list) return;
    keepScrollRef.current = null;
    list.scrollTop = list.scrollHeight - keep.height + keep.top;
  }, [messages]);

  // 이전 메시지 한 페이지를 받아 앞에 붙인다. 붙인 뒤의 목록을 돌려주고, 더 받을 게 없거나 받는 중이면 null
  function loadOlderPage(from: ChatMessage[]): Promise<ChatMessage[] | null> {
    const list = listRef.current;
    // 첫 창이 한 페이지보다 작으면 방 전체가 이미 보이는 것이다
    if (!list || from.length < OLDER_PAGE || olderExhaustedRef.current || loadingOlderRef.current) return Promise.resolve(null);
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    return fetchOlderMessages(room.id, from[0].id)
      .then((older) => {
        if (older.length < OLDER_PAGE) olderExhaustedRef.current = true;
        if (older.length === 0) return null;
        keepScrollRef.current = { height: list.scrollHeight, top: list.scrollTop };
        const newest = older[older.length - 1].id;
        setMessages((current) => {
          const next = [...older, ...(current ?? []).filter((m) => m.id > newest)];
          setCachedMessages(room.id, next);
          return next;
        });
        return [...older, ...from.filter((m) => m.id > newest)];
      })
      .catch(() => {
        // 다시 위로 올리면 또 시도한다
        return null;
      })
      .finally(() => {
        loadingOlderRef.current = false;
        setLoadingOlder(false);
      });
  }

  function loadOlder() {
    if (messages !== null) void loadOlderPage(messages);
  }

  // 그 메시지 줄로 스크롤하고 잠깐 밝힌다. 화면에 없으면 false
  function scrollToMessage(messageId: number): boolean {
    const row = listRef.current?.querySelector<HTMLElement>(`[data-message-id="${messageId}"]`);
    if (!row) return false;
    row.scrollIntoView?.({ block: "center" });
    setHighlightId(messageId);
    return true;
  }

  // 검색 결과나 답장 원본으로 옮겨 간다. 화면보다 오래된 메시지면 이전 페이지를 찾을 때까지 받는다
  async function jumpTo(messageId: number) {
    let current = messages ?? [];
    while (!current.some((m) => m.id === messageId)) {
      // 화면의 첫 메시지보다 새 id 인데 없다면 지워진 것이다
      if (current.length > 0 && current[0].id < messageId) return;
      const next = await loadOlderPage(current);
      if (next === null) return;
      current = next;
    }
    // 방금 받아 붙인 줄은 다음 그리기 뒤에야 있으므로 그때 스크롤한다
    if (!scrollToMessage(messageId)) pendingJumpRef.current = messageId;
  }

  function startReply(message: ChatMessage) {
    setReplyTarget(message);
    inputRef.current?.focus();
  }

  function closeSearch() {
    setSearchOpen(false);
    setSearchQuery("");
    setSearchResults(null);
    inputRef.current?.focus();
  }

  async function runSearch(e: FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q || searching) return;
    setSearching(true);
    try {
      setSearchResults(await searchMessages(room.id, q));
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "메시지를 찾지 못했습니다."));
    } finally {
      setSearching(false);
    }
  }

  function onScroll() {
    const list = listRef.current;
    if (!list) return;
    nearBottomRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    if (list.scrollTop < 24) loadOlder();
  }

  function pickFile(files: FileList | null) {
    const file = files?.[0] ?? null;
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setError("파일 크기는 20MB를 초과할 수 없습니다.");
      return;
    }
    setPendingFile(file);
    setError(null);
    inputRef.current?.focus();
  }

  // 서버가 돌려준 메시지(고친 것/삭제 자리표시)로 그 자리를 바꾼다. 다음 폴링은 ETag 가 달라져 새 창을 받는다
  const replace = useCallback(
    (updated: ChatMessage) => {
      setMessages((current) => {
        const next = (current ?? []).map((m) => (m.id === updated.id ? updated : m));
        setCachedMessages(room.id, next);
        return next;
      });
    },
    [room.id],
  );

  async function saveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing || editing.saving) return;
    const content = editing.draft.trim();
    if (!content) return;
    setEditing({ ...editing, saving: true });
    try {
      replace(await editMessage(editing.id, content));
      setEditing(null);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "메시지를 고치지 못했습니다."));
      setEditing((current) => (current ? { ...current, saving: false } : current));
    }
  }

  async function remove(message: ChatMessage) {
    const whose = message.mine ? "" : `${message.senderName} 님이 보낸 `;
    if (!window.confirm(`${whose}이 메시지를 삭제할까요?\n모든 참여자에게 "삭제된 메시지입니다"로 보입니다.`)) return;
    try {
      replace(await deleteMessage(message.id));
      if (editing?.id === message.id) setEditing(null);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "메시지를 삭제하지 못했습니다."));
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const content = draft.trim();
    if ((!content && !pendingFile) || sending) return;
    setSending(true);
    try {
      const sent = pendingFile
        ? await sendAttachment(room.id, pendingFile, content, replyTarget?.id ?? null)
        : await sendMessage(room.id, content, replyTarget?.id ?? null);
      nearBottomRef.current = true; // 내가 보낸 메시지는 항상 보이게 아래로 내린다
      append([sent]);
      setDraft("");
      setPendingFile(null);
      setReplyTarget(null);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, pendingFile ? "파일을 보내지 못했습니다." : "메시지를 보내지 못했습니다."));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  const canSend = (draft.trim() !== "" || pendingFile !== null) && !sending;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderBottom: "1px solid var(--color-border)" }}>
        <button
          type="button"
          onClick={onBack}
          aria-label="대화 목록으로"
          aria-describedby={otherUnread > 0 ? backHintId : undefined}
          style={{ ...iconButton, display: "flex", alignItems: "center", gap: 2 }}
        >
          ‹{otherUnread > 0 && <UnreadBadge count={otherUnread} />}
        </button>
        {otherUnread > 0 && (
          <span id={backHintId} hidden>
            다른 대화방에 안 읽은 메시지 {otherUnread}건
          </span>
        )}
        <Avatar name={room.type === "COMPANY" ? "공" : room.name} highlight={room.type === "COMPANY"} online={room.otherOnline} bot={room.bot} small />
        <span style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
          <strong style={{ fontSize: 14, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{room.name}</strong>
          {room.type === "COMPANY" ? <span style={mutedText}>직원 전체 공지</span> : room.bot ? <span style={mutedText}>알림 봇</span> : <PresenceText online={room.otherOnline} lastSeenAt={room.otherLastSeenAt} />}
        </span>
        <button
          type="button"
          onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
          aria-label="대화 검색"
          aria-expanded={searchOpen}
          title="대화 검색"
          style={{ ...iconButton, marginLeft: "auto", flexShrink: 0, display: "flex", color: searchOpen ? "var(--color-primary)" : "var(--color-text-muted)" }}
        >
          <ChatIcon name="search" size={16} />
        </button>
      </div>

      {searchOpen && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "8px 12px", borderBottom: "1px solid var(--color-border)" }}>
          <form onSubmit={runSearch} style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") closeSearch();
              }}
              placeholder="찾을 단어"
              aria-label="메시지 검색어"
              maxLength={100}
              style={searchInput}
            />
            <button type="submit" disabled={!searchQuery.trim() || searching} className="chat-search-button">
              찾기
            </button>
            <button type="button" onClick={closeSearch} aria-label="검색 닫기" style={{ ...iconButton, fontSize: 18 }}>
              ×
            </button>
          </form>
          {searching && <LogoLoader size={20} style={{ padding: "4px 0" }} />}
          {searchResults !== null && !searching && searchResults.length === 0 && <p style={{ ...mutedText, margin: 0 }}>검색 결과가 없습니다.</p>}
          {searchResults !== null && !searching && searchResults.length > 0 && (
            <>
              <span style={mutedText}>검색 결과 {searchResults.length}건{searchResults.length >= 50 ? " (최근 50건까지)" : ""}</span>
              <ul aria-label="검색 결과" style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: 180, overflowY: "auto", display: "flex", flexDirection: "column", gap: 2 }}>
                {searchResults.map((result) => (
                  <li key={result.id}>
                    <button type="button" onClick={() => void jumpTo(result.id)} aria-label={`검색 결과로 이동: ${result.content}`} className="chat-search-result">
                      <span style={{ ...mutedText, fontSize: 11, flexShrink: 0 }}>
                        {result.senderName} · {formatMessageTime(result.createdAt)}
                      </span>
                      <span style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        <AttachAwareText text={result.content} query={searchQuery.trim()} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <div ref={listRef} onScroll={onScroll} style={{ flex: 1, overflowY: "auto", minHeight: 0, padding: 12, display: "flex", flexDirection: "column", gap: 8 }} aria-live="polite">
        {/* 이전 메시지를 받는 동안 목록 맨 위에 공통 로딩 이미지를 작게 보여준다 */}
        {loadingOlder && <LogoLoader size={20} style={{ padding: "4px 0" }} />}
        {messages === null && !error && <LogoLoader size={28} style={{ padding: "28px 0" }} />}
        {messages !== null && messages.length === 0 && <p style={{ ...mutedText, textAlign: "center" }}>첫 메시지를 보내 보세요.</p>}
        {messages?.map((message, index) => {
          const previous = messages[index - 1];
          const showName = !message.mine && (!previous || previous.senderId !== message.senderId);
          // ⋯ 메뉴: 내가 보낸 메시지(고치기·지우기), 관리자는 모든 메시지(지우기만). 우클릭 메뉴는 상대 메시지에도 열려 답장할 수 있다.
          // 삭제된 메시지에는 둘 다 없다
          const editable = (message.mine || admin) && !message.deleted;
          const menuable = editable || (!message.mine && !message.deleted);
          const isEditing = editing?.id === message.id;
          return (
            <div
              key={message.id}
              data-message-id={message.id}
              className={highlightId === message.id ? "chat-message-row is-highlighted" : "chat-message-row"}
              style={{ display: "flex", flexDirection: "column", alignItems: message.mine ? "flex-end" : "flex-start", gap: 2 }}
            >
              {showName && <span style={{ ...mutedText, marginLeft: 4 }}>{message.senderName}</span>}
              <div style={{ display: "flex", alignItems: "flex-end", gap: 6, flexDirection: message.mine ? "row-reverse" : "row", maxWidth: "100%" }}>
                <span
                  onContextMenu={
                    menuable
                      ? (e) => {
                          e.preventDefault();
                          setMessageMenu({ message, x: e.clientX, y: e.clientY });
                        }
                      : undefined
                  }
                  style={{
                    maxWidth: 230,
                    padding: "8px 12px",
                    borderRadius: 14,
                    borderBottomRightRadius: message.mine ? 4 : 14,
                    borderBottomLeftRadius: message.mine ? 14 : 4,
                    fontSize: 13.5,
                    lineHeight: 1.5,
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                    ...(message.deleted
                      ? { color: "var(--color-text-muted)", backgroundColor: "transparent", border: "1px dashed var(--color-border)", fontStyle: "italic" }
                      : {
                          color: message.mine ? "var(--color-primary-text)" : "var(--color-text)",
                          backgroundColor: message.mine ? "var(--color-primary)" : "var(--color-button-bg)",
                        }),
                  }}
                >
                  {message.deleted ? (
                    "삭제된 메시지입니다"
                  ) : isEditing && editing ? (
                    <form onSubmit={saveEdit} style={{ display: "flex", flexDirection: "column", gap: 6, width: 206 }}>
                      <textarea
                        autoFocus
                        aria-label="메시지 수정"
                        value={editing.draft}
                        maxLength={2000}
                        rows={3}
                        onChange={(e) => setEditing({ ...editing, draft: e.target.value })}
                        onKeyDown={(e) => {
                          // Enter 로 저장, Shift+Enter 로 줄바꿈, Esc 로 취소
                          if (e.key === "Escape") setEditing(null);
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            e.currentTarget.form?.requestSubmit();
                          }
                        }}
                        style={{ width: "100%", boxSizing: "border-box", resize: "vertical", padding: "6px 8px", fontSize: 13.5, lineHeight: 1.5, borderRadius: 8, border: "1px solid rgba(255,255,255,0.5)", backgroundColor: "rgba(255,255,255,0.14)", color: "inherit", outline: "none", fontFamily: "inherit" }}
                      />
                      <span style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                        <button type="button" onClick={() => setEditing(null)} className="chat-edit-button">
                          취소
                        </button>
                        <button type="submit" disabled={!editing.draft.trim() || editing.saving} className="chat-edit-button chat-edit-button-primary">
                          저장
                        </button>
                      </span>
                    </form>
                  ) : (
                    <>
                      {message.replyTo && <ReplyQuote reply={message.replyTo} mine={message.mine} onClick={() => void jumpTo(message.replyTo!.id)} />}
                      {message.attachment && <AttachmentBubble attachment={message.attachment} mine={message.mine} />}
                      {attachmentCaption(message) !== null && (room.bot ? <BotText text={attachmentCaption(message)!} /> : <LinkifiedText text={attachmentCaption(message)!} />)}
                    </>
                  )}
                </span>
                {/* 시간 칸: 내 메시지는 말풍선 왼쪽에 놓이고, 읽음 표시 숫자는 시간 위 오른쪽(말풍선 쪽)에 붙는다 */}
                <span style={{ ...mutedText, fontSize: 10, flexShrink: 0, display: "flex", flexDirection: "column", alignItems: message.mine ? "flex-end" : "flex-start", gap: 1 }}>
                  {/* 읽음 표시: 내 메시지를 아직 안 읽은 사람 수. 모두 읽으면 사라진다 (1:1 방이면 1) */}
                  {message.mine && !message.deleted && message.unreadBy > 0 && (
                    <span aria-label={`안 읽음 ${message.unreadBy}`} style={{ color: "var(--color-primary)", fontWeight: 700, fontSize: 11, lineHeight: 1 }}>
                      {message.unreadBy}
                    </span>
                  )}
                  <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    {editable && (
                      <button
                        type="button"
                        className="chat-message-more"
                        aria-label={`메시지 메뉴 열기: ${message.content}`}
                        aria-expanded={messageMenu?.message.id === message.id}
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setMessageMenu({ message, x: rect.left, y: rect.bottom + 4 });
                        }}
                      >
                        ⋯
                      </button>
                    )}
                    <span>
                      {formatMessageTime(message.createdAt)}
                      {message.editedAt && !message.deleted && " · 수정됨"}
                    </span>
                  </span>
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {messageMenu && (
        <ContextMenu
          label="메시지 메뉴"
          x={messageMenu.x}
          y={messageMenu.y}
          onClose={() => setMessageMenu(null)}
          items={[
            // 상대 메시지에는 답장. 내 메시지는 보낸 지 5분이 지나면 수정은 빠지고 삭제만 남는다. 관리자는 남의 메시지도 지운다
            ...(!messageMenu.message.mine ? [{ label: "답장", onSelect: () => startReply(messageMenu.message) }] : []),
            ...(messageMenu.message.mine && canEditMessage(messageMenu.message)
              ? [{ label: "수정", onSelect: () => setEditing({ id: messageMenu.message.id, draft: messageMenu.message.content, saving: false }) }]
              : []),
            ...(messageMenu.message.mine || admin ? [{ label: "삭제", onSelect: () => void remove(messageMenu.message), danger: true }] : []),
          ]}
        />
      )}

      {error && <p style={{ margin: 0, padding: "4px 12px", fontSize: 12, color: "var(--color-danger)" }}>{error}</p>}
      {!canWrite && (
        <p style={{ ...mutedText, margin: 0, padding: "12px 14px", borderTop: "1px solid var(--color-border)", textAlign: "center" }}>
          {room.bot ? "STAR Bot 이 보내는 알림 방입니다. 답장은 할 수 없습니다." : "공지 방에는 관리자·팀장만 글을 쓸 수 있습니다."}
        </p>
      )}
      {canWrite && replyTarget && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px 0", borderTop: "1px solid var(--color-border)" }}>
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2, padding: "6px 10px", borderRadius: 8, borderLeft: "3px solid var(--color-primary)", backgroundColor: "var(--color-button-bg)", fontSize: 12 }}>
            <span style={{ fontWeight: 700, color: "var(--color-primary)" }}>{replyTarget.senderName}에게 답장</span>
            <span style={{ ...mutedText, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              <AttachAwareText text={replyTarget.content} />
            </span>
          </span>
          <button type="button" onClick={() => setReplyTarget(null)} aria-label="답장 취소" style={{ ...iconButton, fontSize: 18 }}>
            ×
          </button>
        </div>
      )}
      {canWrite && pendingFile && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px 0", fontSize: 12, color: "var(--color-text)" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, maxWidth: "100%", padding: "4px 10px", borderRadius: 999, border: "1px solid var(--color-border)", backgroundColor: "var(--color-button-bg)" }}>
            <ChatIcon name="attach" size={13} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 200 }}>{pendingFile.name}</span>
            <span style={mutedText}>{formatBytes(pendingFile.size)}</span>
            <button type="button" onClick={() => setPendingFile(null)} aria-label="첨부 취소" style={{ ...iconButton, fontSize: 14, padding: "0 2px" }}>
              ×
            </button>
          </span>
        </div>
      )}
      {canWrite && (
      <form onSubmit={submit} style={{ display: "flex", gap: 8, padding: "10px 12px", borderTop: pendingFile || replyTarget ? "none" : "1px solid var(--color-border)" }}>
        <input
          ref={fileInputRef}
          type="file"
          accept={ATTACHMENT_ACCEPT}
          onChange={(e) => {
            pickFile(e.target.files);
            e.target.value = "";
          }}
          aria-label="파일 첨부"
          style={{ display: "none" }}
        />
        {/* 입력창 안 오른쪽 끝에 파일 첨부(+) 버튼을 겹쳐 둔다 */}
        <span style={{ position: "relative", flex: 1, minWidth: 0, display: "flex" }}>
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Esc 로 답장을 접는다
              if (e.key === "Escape" && replyTarget) setReplyTarget(null);
            }}
            placeholder={pendingFile ? "파일과 함께 보낼 말 (선택)" : replyTarget ? "답장 입력" : "메시지 입력"}
            aria-label="메시지 입력"
            maxLength={2000}
            style={{
              flex: 1,
              minWidth: 0,
              padding: "9px 38px 9px 12px",
              fontSize: 13.5,
              borderRadius: 10,
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg)",
              color: "var(--color-text)",
              outline: "none",
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={sending}
            title="파일 첨부 (20MB 이하: pdf, docx, xlsx, zip, png, jpg)"
            aria-label="파일 첨부 열기"
            className="chat-attach-button"
            style={{
              // 배경·테두리 없이 + 글자만. 위치·회전·확대는 CSS(.chat-attach-button)에서
              position: "absolute",
              right: 8,
              top: "50%",
              width: 24,
              height: 24,
              border: "none",
              backgroundColor: "transparent",
              color: pendingFile ? "var(--color-primary)" : "var(--color-text-muted)",
              fontSize: 22,
              fontWeight: 300,
              lineHeight: 1,
              padding: 0,
              cursor: sending ? "default" : "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            +
          </button>
        </span>
        <button
          type="submit"
          disabled={!canSend}
          style={{
            padding: "0 14px",
            fontSize: 13,
            fontWeight: 700,
            borderRadius: 10,
            border: "none",
            backgroundColor: "var(--color-primary)",
            color: "var(--color-primary-text)",
            cursor: canSend ? "pointer" : "default",
            opacity: canSend ? 1 : 0.5,
          }}
        >
          {sending && pendingFile ? <LogoLoader inline label="전송 중" /> : "보내기"}
        </button>
      </form>
      )}
    </div>
  );
}

// 말풍선 안의 파일: 사진이면 바로 보여주고, 그 밖의 파일은 이름·크기와 함께 눌러서 받는다 (인증이 필요해 fetch 로 받는다)
// 답장 말풍선 위에 붙는 원본 요약. 누르면 원본으로 옮겨 간다. 파란 말풍선(내 것) 안에서는 흰색 계열로
function ReplyQuote({ reply, mine, onClick }: { reply: ReplyPreview; mine: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`답장 원본 보기: ${reply.content}`}
      className="chat-reply-quote"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 1,
        width: "100%",
        boxSizing: "border-box",
        marginBottom: 6,
        padding: "4px 8px",
        borderRadius: 8,
        borderLeft: mine ? "3px solid rgba(255,255,255,0.75)" : "3px solid var(--color-primary)",
        backgroundColor: mine ? "rgba(255,255,255,0.16)" : "color-mix(in srgb, var(--color-primary) 10%, var(--color-surface))",
        color: "inherit",
      }}
    >
      <span style={{ fontSize: 11, fontWeight: 700, opacity: 0.9 }}>{reply.senderName}</span>
      <span style={{ fontSize: 12, opacity: 0.85, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontStyle: reply.deleted ? "italic" : "normal" }}>
        {reply.deleted ? "삭제된 메시지입니다" : <AttachAwareText text={reply.content} />}
      </span>
    </button>
  );
}

// 파일만 보낸 메시지의 본문("📎 파일명")은 이모티콘 대신 클립 아이콘으로 그린다 (방 목록 미리보기, 검색 결과, 답장 요약).
// query 가 있으면 남은 글에서 찾은 단어를 밝힌다
const ATTACH_PREFIX = "📎 ";
function AttachAwareText({ text, query = "" }: { text: string; query?: string }) {
  if (!text.startsWith(ATTACH_PREFIX)) return <HighlightedText text={text} query={query} />;
  return (
    <>
      <ChatIcon name="attach" size={12} style={{ verticalAlign: "-1px", marginRight: 4 }} />
      <HighlightedText text={text.slice(ATTACH_PREFIX.length)} query={query} />
    </>
  );
}

// 검색 결과에서 찾은 단어를 밝힌다 (대소문자 없이)
function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const lower = text.toLowerCase();
  const needle = query.toLowerCase();
  const parts: { text: string; hit: boolean }[] = [];
  let index = 0;
  while (index < text.length) {
    const at = lower.indexOf(needle, index);
    if (at < 0) {
      parts.push({ text: text.slice(index), hit: false });
      break;
    }
    if (at > index) parts.push({ text: text.slice(index, at), hit: false });
    parts.push({ text: text.slice(at, at + needle.length), hit: true });
    index = at + needle.length;
  }
  return (
    <>
      {parts.map((part, i) =>
        part.hit ? (
          <mark key={i} style={{ backgroundColor: "color-mix(in srgb, var(--color-primary) 25%, transparent)", color: "inherit", borderRadius: 3, padding: "0 1px" }}>
            {part.text}
          </mark>
        ) : (
          <Fragment key={i}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

function AttachmentBubble({ attachment, mine }: { attachment: ChatAttachment; mine: boolean }) {
  const [downloading, setDownloading] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  async function download() {
    if (downloading) return;
    setDownloading(true);
    setFailed(null);
    try {
      await downloadFile(attachment.downloadUrl, attachment.filename);
    } catch (err) {
      setFailed(errorMessage(err, "파일을 받지 못했습니다."));
    } finally {
      setDownloading(false);
    }
  }

  if (isImageAttachment(attachment)) {
    return <ChatImage attachment={attachment} />;
  }
  return (
    <span style={{ display: "block", marginBottom: 4 }}>
      <button
        type="button"
        onClick={download}
        disabled={downloading}
        aria-label={`파일 받기: ${attachment.filename}`}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          width: "100%",
          padding: "6px 8px",
          borderRadius: 8,
          border: `1px solid ${mine ? "rgba(255,255,255,0.45)" : "var(--color-border)"}`,
          backgroundColor: mine ? "rgba(255,255,255,0.12)" : "var(--color-surface)",
          color: "inherit",
          textAlign: "left",
          cursor: downloading ? "default" : "pointer",
          font: "inherit",
        }}
      >
        <ChatIcon name="attach" size={18} />
        <span style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{attachment.filename}</span>
          <span style={{ fontSize: 11, opacity: 0.8 }}>{downloading ? <LogoLoader inline label="받는 중" /> : formatBytes(attachment.size)}</span>
        </span>
      </button>
      {failed && <span style={{ display: "block", marginTop: 2, fontSize: 11, color: mine ? "#fecaca" : "var(--color-danger)" }}>{failed}</span>}
    </span>
  );
}

// 사진 첨부: 말풍선 안에 작게 보여주고, 누르면 화면 가득 크게 본다. 다운로드에 인증이 필요해 fetch 로 받아 object URL 로 그린다.
function ChatImage({ attachment }: { attachment: ChatAttachment }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [enlarged, setEnlarged] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    fetchBlob(attachment.downloadUrl)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.downloadUrl]);

  if (failed) {
    return <span style={{ display: "block", fontSize: 12, opacity: 0.8, marginBottom: 4 }}>사진을 불러오지 못했습니다: {attachment.filename}</span>;
  }
  return (
    <>
      <button
        type="button"
        onClick={() => src && setEnlarged(true)}
        aria-label={`사진 크게 보기: ${attachment.filename}`}
        className="chat-image-thumb"
        style={{ display: "block", width: 200, maxWidth: "100%", padding: 0, marginBottom: 4, border: "1px solid var(--color-border)", background: "var(--color-surface)", cursor: src ? "zoom-in" : "default", borderRadius: 10, overflow: "hidden" }}
      >
        {src === null ? (
          <span aria-label={`${attachment.filename} 불러오는 중`} style={{ display: "block", height: 140, borderRadius: 10, backgroundColor: "var(--color-surface)" }} />
        ) : (
          <img src={src} alt={attachment.filename} style={{ display: "block", width: "100%", height: "auto", borderRadius: 10, backgroundColor: "var(--color-surface)" }} />
        )}
      </button>
      {enlarged && src && createPortal(<ImageViewer src={src} filename={attachment.filename} onClose={() => setEnlarged(false)} />, document.body)}
    </>
  );
}

// 사진을 크게 보는 창. 채팅 패널은 애니메이션(transform) 때문에 그 안의 fixed 요소가 패널 크기에 갇히므로
// body 에 따로 띄우고, 채팅 패널 왼쪽 옆에 사진의 원래 크기(화면에 들어가는 한도까지)로 맞춘다.
const CHAT_PANEL_RIGHT = 20;
const CHAT_PANEL_WIDTH = 360;
const VIEWER_GAP = 12;

// 헤더 아래부터 화면 끝까지가 뷰어가 놓일 수 있는 영역. 헤더가 없으면(테스트 등) 위 여백만 둔다
function headerBottom(): number {
  const header = document.querySelector("header");
  return header ? header.getBoundingClientRect().bottom : 0;
}
const VIEWER_TITLE_HEIGHT = 40;

function ImageViewer({ src, filename, onClose }: { src: string; filename: string; onClose: () => void }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [areaTop, setAreaTop] = useState(() => headerBottom() + VIEWER_GAP);
  useEffect(() => {
    function onResize() {
      setAreaTop(headerBottom() + VIEWER_GAP);
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // 사진의 원래 크기를 읽어, 채팅 패널 왼쪽의 남은 폭과 "헤더 아래" 높이 안에 들어가도록 같은 비율로 줄인다
  function fit(naturalW: number, naturalH: number) {
    const maxW = Math.max(200, window.innerWidth - (CHAT_PANEL_RIGHT + CHAT_PANEL_WIDTH + VIEWER_GAP) - 24);
    const maxH = Math.max(160, window.innerHeight - areaTop - VIEWER_GAP - VIEWER_TITLE_HEIGHT - 2);
    const ratio = Math.min(1, maxW / naturalW, maxH / naturalH);
    setSize({ w: Math.round(naturalW * ratio), h: Math.round(naturalH * ratio) });
  }

  return (
    // 헤더 아래 영역 안에서 세로 가운데. 바깥 상자는 클릭을 막지 않는다
    <div style={{ position: "fixed", top: areaTop, bottom: VIEWER_GAP, right: CHAT_PANEL_RIGHT + CHAT_PANEL_WIDTH + VIEWER_GAP, zIndex: 96, display: "flex", alignItems: "center", pointerEvents: "none" }}>
    <section
      role="dialog"
      aria-label={`사진 크게 보기: ${filename}`}
      className="chat-image-viewer"
      style={{
        pointerEvents: "auto",
        width: size ? size.w + 2 : 240,
        maxWidth: `calc(100vw - ${CHAT_PANEL_RIGHT + CHAT_PANEL_WIDTH + VIEWER_GAP + 24}px)`,
        maxHeight: "100%",
        display: "flex",
        flexDirection: "column",
        borderRadius: 12,
        border: "1px solid var(--color-border)",
        backgroundColor: "var(--color-surface)",
        boxShadow: "0 16px 40px rgba(0, 0, 0, 0.22)",
        overflow: "hidden",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, height: VIEWER_TITLE_HEIGHT, boxSizing: "border-box", padding: "0 10px 0 12px", borderBottom: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)", flexShrink: 0 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{filename}</span>
        <button type="button" onClick={onClose} aria-label="사진 닫기" style={{ ...iconButton, fontSize: 20 }}>
          ×
        </button>
      </div>
      <img
        src={src}
        alt={filename}
        onLoad={(e) => fit(e.currentTarget.naturalWidth || 1, e.currentTarget.naturalHeight || 1)}
        style={{ display: "block", width: size ? size.w : "100%", height: size ? size.h : "auto", maxWidth: "100%", backgroundColor: "var(--color-surface)" }}
      />
    </section>
    </div>
  );
}

// 온라인이면 초록 점, 아니면 회색 글자로 마지막 접속
// STAR Bot 알림 본문: 첫 줄 "[알림]" 머리말은 파란 굵은 글씨로 한 줄을 차지하고, 그 아래 제목·항목이 이어진다
const BOT_PREFIX = "[알림]";
function BotText({ text }: { text: string }) {
  if (!text.startsWith(BOT_PREFIX)) return <LinkifiedText text={text} />;
  return (
    <>
      <span style={{ display: "block", color: "var(--color-primary)", fontWeight: 700 }}>{BOT_PREFIX}</span>
      <LinkifiedText text={text.slice(BOT_PREFIX.length).replace(/^[\s]+/, "")} />
    </>
  );
}

function PresenceText({ online, lastSeenAt }: { online: boolean; lastSeenAt: string | null }) {
  return (
    <span style={{ ...mutedText, display: "flex", alignItems: "center", gap: 4, color: online ? "#16a34a" : "var(--color-text-muted)" }}>
      {online && <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", backgroundColor: "#22c55e" }} />}
      {formatPresence(online, lastSeenAt)}
    </span>
  );
}

function Avatar({ name, highlight = false, online = false, small = false, bot = false }: { name: string; highlight?: boolean; online?: boolean; small?: boolean; bot?: boolean }) {
  const size = small ? 26 : 34;
  return (
    <span aria-hidden="true" style={{ position: "relative", flexShrink: 0, width: size, height: size }}>
      <span
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: small ? 12 : 14,
          fontWeight: 700,
          color: highlight ? "var(--color-primary-text)" : "var(--color-text)",
          backgroundColor: highlight ? "var(--color-primary)" : "var(--color-button-bg)",
        }}
      >
        {bot ? <img src={botAvatar} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", display: "block" }} /> : initials(name)}
      </span>
      {/* 온라인 표시: 아바타 오른쪽 아래 초록 점 */}
      {online && (
        <span
          style={{
            position: "absolute",
            right: -1,
            bottom: -1,
            width: small ? 9 : 11,
            height: small ? 9 : 11,
            borderRadius: "50%",
            backgroundColor: "#22c55e",
            border: "2px solid var(--color-surface)",
          }}
        />
      )}
    </span>
  );
}

// 안 읽은 수 배지. 공지 알림은 빨강(danger), 일반 메시지는 파랑(primary).
export function UnreadBadge({ count, tone = "danger" }: { count: number; tone?: "danger" | "primary" }) {
  return (
    <span
      style={{
        minWidth: 18,
        height: 18,
        padding: "0 5px",
        borderRadius: 999,
        backgroundColor: tone === "danger" ? "var(--color-danger)" : "var(--color-primary)",
        color: "#fff",
        fontSize: 11,
        fontWeight: 700,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
