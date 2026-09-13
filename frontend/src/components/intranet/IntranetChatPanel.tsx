import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../../api/client";
import { LinkifiedText } from "../LinkifiedText";
import { usePoll } from "../../lib/usePoll";
import { LogoLoader } from "../LogoLoader";
import { getCachedChatUsers, getCachedMessages, getCachedRooms, loadChatUsers, loadRooms, setCachedMessages, setCachedRooms } from "./chatCache";
import {
  fetchMessages,
  formatMessageTime,
  formatPresence,
  matchesName,
  openDirectRoom,
  reconcileMessages,
  sameMessages,
  sameRooms,
  sendMessage,
  sortChatUsers,
  unreadCountsOf,
  type ChatMessage,
  type ChatRoomSummary,
  type ChatUser,
  type UnreadCounts,
} from "../../api/messenger";

// 방 목록·방 안 화면을 몇 초마다 새로 읽는 간격. 테스트에서는 크게 줘서 끈다.
const DEFAULT_ROOMS_POLL_MS = 5000;
const DEFAULT_MESSAGES_POLL_MS = 3000;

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

// 사내 채팅 패널. 왼쪽 목록에서 방을 고르면 그 방의 대화가 열린다. 전체 방 하나와 동료와의 1:1 방을 쓴다.
export function IntranetChatPanel({
  roomsPollMs = DEFAULT_ROOMS_POLL_MS,
  messagesPollMs = DEFAULT_MESSAGES_POLL_MS,
  onUnreadChange,
  admin = false,
}: {
  roomsPollMs?: number;
  messagesPollMs?: number;
  // 관리자만 전체 방에 글을 쓸 수 있다 (서버도 같은 규칙으로 거절한다)
  admin?: boolean;
  // 방 목록을 읽을 때마다 안 읽은 수(일반/공지)를 알려 준다 (버튼 배지용)
  onUnreadChange?: (counts: UnreadCounts) => void;
}) {
  // 지난번에 본 목록이 있으면 그걸로 시작하고(로딩 아이콘 없이) 아래 effect 가 서버 값으로 바꾼다
  const [rooms, setRooms] = useState<ChatRoomSummary[] | null>(getCachedRooms);
  const [error, setError] = useState<string | null>(null);
  const [openRoom, setOpenRoom] = useState<ChatRoomSummary | null>(null);
  const [picking, setPicking] = useState(false);
  const [users, setUsers] = useState<ChatUser[] | null>(null);
  // 이름 검색어. 목록 ↔ 새 대화를 오갈 때 비운다
  const [query, setQuery] = useState("");
  // 안 읽은 총합은 바뀌었을 때만 버튼에 알린다 (폴링마다 부모가 다시 그리지 않게)
  const onUnreadRef = useRef(onUnreadChange);
  useEffect(() => {
    onUnreadRef.current = onUnreadChange;
  });
  const lastUnreadRef = useRef<UnreadCounts | null>(null);

  // 목록 화면일 때만 주기적으로 갱신한다 (방 안에서는 메시지 폴링이 대신한다).
  // 방에서 목록으로 돌아올 때(openRoom → null)도 폴링이 다시 시작되며 목록을 새로 읽는다.
  usePoll(
    (isLatest) =>
      loadRooms()
        .then((list) => {
          // 늦게 도착한 옛 응답은 캐시에도 화면에도 반영하지 않는다
          if (!isLatest()) return;
          setCachedRooms(list);
          setRooms((current) => (current !== null && sameRooms(current, list) ? current : list));
          setError(null);
          const unread = unreadCountsOf(list);
          const previous = lastUnreadRef.current;
          if (!previous || previous.messages !== unread.messages || previous.notices !== unread.notices) {
            lastUnreadRef.current = unread;
            onUnreadRef.current?.(unread);
          }
        })
        .catch((err) => isLatest() && setError(errorMessage(err, "대화 목록을 불러오지 못했습니다."))),
    roomsPollMs,
    openRoom === null,
  );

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

  // 검색어로 거른 목록. 동료는 최근 접속 순으로 놓는다 (온라인 → 최근 접속 → 기록 없음)
  const visibleRooms = (rooms ?? []).filter((room) => matchesName(query, room.name));
  const visibleUsers = sortChatUsers(users ?? []).filter((user) => matchesName(query, user.fullName, user.department));

  if (openRoom) {
    return (
      // key 로 방마다 새 인스턴스를 쓴다: 다른 방으로 바뀔 때 이전 방의 메시지·스크롤·폴링이 섞이지 않게
      <RoomView
        key={openRoom.id}
        room={openRoom}
        pollMs={messagesPollMs}
        canWrite={openRoom.type !== "COMPANY" || admin}
        // 목록으로 돌아가면 위 effect 가 목록을 다시 읽는다
        onBack={() => setOpenRoom(null)}
      />
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", borderBottom: "1px solid var(--color-border)" }}>
        <strong style={{ fontSize: 14, color: "var(--color-text)" }}>{picking ? "새 대화" : "사내 채팅"}</strong>
        {picking ? (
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
        ) : (
          <button
            type="button"
            onClick={() => void startPicking()}
            onMouseEnter={preloadUsers}
            style={{ ...iconButton, fontSize: 13, color: "var(--color-primary)", fontWeight: 600 }}
          >
            + 새 대화
          </button>
        )}
      </div>
      {error && <p style={{ margin: 0, padding: "8px 14px", fontSize: 12, color: "var(--color-danger)" }}>{error}</p>}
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
          visibleRooms.map((room) => (
            <button key={room.id} type="button" onClick={() => setOpenRoom(room)} style={listButton} aria-label={`${room.name} 대화방 열기`}>
              <Avatar name={room.type === "COMPANY" ? "전" : room.name} highlight={room.type === "COMPANY"} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: room.unreadCount > 0 ? 700 : 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{room.name}</span>
                  {room.lastMessageAt && <span style={{ ...mutedText, flexShrink: 0 }}>{formatMessageTime(room.lastMessageAt)}</span>}
                </span>
                <span style={{ ...mutedText, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {room.lastMessage ? `${room.type === "COMPANY" ? `${room.lastSenderName}: ` : ""}${room.lastMessage}` : "아직 대화가 없습니다"}
                </span>
              </span>
              {room.unreadCount > 0 && <UnreadBadge count={room.unreadCount} />}
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function RoomView({ room, pollMs, canWrite, onBack }: { room: ChatRoomSummary; pollMs: number; canWrite: boolean; onBack: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(() => getCachedMessages(room.id));
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // 사용자가 옛 메시지를 읽으려고 위로 올려 둔 상태인지 (그때는 새 메시지가 와도 아래로 끌어내리지 않는다)
  const nearBottomRef = useRef(true);
  const lastMessageIdRef = useRef<number | null>(null);
  const loadedOnceRef = useRef(false);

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

  // 폴링은 매번 최근 메시지 창을 통째로 받아 화면과 겹쳐 맞춘다. 새 메시지만 받으면 공지 수정·삭제처럼
  // 이미 있던 메시지가 바뀌거나 사라진 것을 알 수 없기 때문이다. 내용이 같으면 상태를 바꾸지 않아 다시 그리지 않는다.
  usePoll(
    (isLatest) =>
      fetchMessages(room.id)
        .then((latest) => {
          if (!isLatest()) return;
          const first = !loadedOnceRef.current;
          loadedOnceRef.current = true;
          setMessages((current) => {
            // 방을 연 뒤 첫 응답은 서버 창을 그대로 믿는다(캐시에만 남아 있던, 서버에서 지워진 옛 메시지를 털어낸다).
            // 그 뒤로는 화면과 겹쳐 맞춰 스크롤 위치와 오래된 메시지를 유지한다.
            const next = current === null || first ? (current !== null && sameMessages(current, latest) ? current : latest) : reconcileMessages(current, latest);
            if (next !== current) setCachedMessages(room.id, next);
            return next;
          });
          setError(null);
        })
        .catch((err) => {
          // 처음 열 때만 오류를 보여주고, 폴링 중 잠깐의 네트워크 문제는 다음 폴링에서 회복된다
          if (!loadedOnceRef.current && isLatest()) setError(errorMessage(err, "메시지를 불러오지 못했습니다."));
        }),
    pollMs,
  );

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

  function onScroll() {
    const list = listRef.current;
    if (list) nearBottomRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      const sent = await sendMessage(room.id, content);
      nearBottomRef.current = true; // 내가 보낸 메시지는 항상 보이게 아래로 내린다
      append([sent]);
      setDraft("");
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "메시지를 보내지 못했습니다."));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderBottom: "1px solid var(--color-border)" }}>
        <button type="button" onClick={onBack} aria-label="대화 목록으로" style={iconButton}>
          ‹
        </button>
        <Avatar name={room.type === "COMPANY" ? "전" : room.name} highlight={room.type === "COMPANY"} online={room.otherOnline} small />
        <span style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
          <strong style={{ fontSize: 14, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{room.name}</strong>
          {room.type === "COMPANY" ? <span style={mutedText}>직원 전체</span> : <PresenceText online={room.otherOnline} lastSeenAt={room.otherLastSeenAt} />}
        </span>
      </div>

      <div ref={listRef} onScroll={onScroll} style={{ flex: 1, overflowY: "auto", minHeight: 0, padding: 12, display: "flex", flexDirection: "column", gap: 8 }} aria-live="polite">
        {messages === null && !error && <LogoLoader size={28} style={{ padding: "28px 0" }} />}
        {messages !== null && messages.length === 0 && <p style={{ ...mutedText, textAlign: "center" }}>첫 메시지를 보내 보세요.</p>}
        {messages?.map((message, index) => {
          const previous = messages[index - 1];
          const showName = !message.mine && (!previous || previous.senderId !== message.senderId);
          if (message.noticePostId !== null) {
            // 공지 게시 알림: 누가 보냈든 가로를 꽉 채운 카드로 제목·요약·시간·작성자를 보여주고, 공지 상세(인트라넷 경로)로 이어진다.
            // 공지가 삭제되면 서버가 이 메시지도 지우므로 삭제된 글로 가는 카드는 남지 않는다.
            const title = message.content.replace(/^📢 새 공지: /, "");
            return (
              <Link
                key={message.id}
                to={`/board/${message.noticePostId}`}
                aria-label={`공지 보기: ${title}`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "10px 14px",
                  borderRadius: 12,
                  border: "1px solid var(--color-primary)",
                  backgroundColor: "color-mix(in srgb, var(--color-primary) 8%, var(--color-surface))",
                  color: "var(--color-text)",
                  textDecoration: "none",
                }}
              >
                <span style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.4, wordBreak: "break-word" }}>📢 {title}</span>
                {message.noticeSummary && <span style={{ fontSize: 13, lineHeight: 1.5, color: "var(--color-text)", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{message.noticeSummary}</span>}
                <span style={mutedText}>
                  {formatMessageTime(message.createdAt)} · {message.senderName}
                </span>
              </Link>
            );
          }
          return (
            <div key={message.id} style={{ display: "flex", flexDirection: "column", alignItems: message.mine ? "flex-end" : "flex-start", gap: 2 }}>
              {showName && <span style={{ ...mutedText, marginLeft: 4 }}>{message.senderName}</span>}
              <div style={{ display: "flex", alignItems: "flex-end", gap: 6, flexDirection: message.mine ? "row-reverse" : "row", maxWidth: "100%" }}>
                <span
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
                    color: message.mine ? "var(--color-primary-text)" : "var(--color-text)",
                    backgroundColor: message.mine ? "var(--color-primary)" : "var(--color-button-bg)",
                  }}
                >
                  <LinkifiedText text={message.content} />
                </span>
                <span style={{ ...mutedText, fontSize: 10, flexShrink: 0 }}>{formatMessageTime(message.createdAt)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {error && <p style={{ margin: 0, padding: "4px 12px", fontSize: 12, color: "var(--color-danger)" }}>{error}</p>}
      {!canWrite && (
        <p style={{ ...mutedText, margin: 0, padding: "12px 14px", borderTop: "1px solid var(--color-border)", textAlign: "center" }}>전체 방에는 관리자만 글을 쓸 수 있습니다.</p>
      )}
      {canWrite && (
      <form onSubmit={submit} style={{ display: "flex", gap: 8, padding: "10px 12px", borderTop: "1px solid var(--color-border)" }}>
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="메시지 입력"
          aria-label="메시지 입력"
          maxLength={2000}
          style={{
            flex: 1,
            minWidth: 0,
            padding: "9px 12px",
            fontSize: 13.5,
            borderRadius: 10,
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-bg)",
            color: "var(--color-text)",
            outline: "none",
          }}
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          style={{
            padding: "0 14px",
            fontSize: 13,
            fontWeight: 700,
            borderRadius: 10,
            border: "none",
            backgroundColor: "var(--color-primary)",
            color: "var(--color-primary-text)",
            cursor: !draft.trim() || sending ? "default" : "pointer",
            opacity: !draft.trim() || sending ? 0.5 : 1,
          }}
        >
          보내기
        </button>
      </form>
      )}
    </div>
  );
}

// 온라인이면 초록 점, 아니면 회색 글자로 마지막 접속
function PresenceText({ online, lastSeenAt }: { online: boolean; lastSeenAt: string | null }) {
  return (
    <span style={{ ...mutedText, display: "flex", alignItems: "center", gap: 4, color: online ? "#16a34a" : "var(--color-text-muted)" }}>
      {online && <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", backgroundColor: "#22c55e" }} />}
      {formatPresence(online, lastSeenAt)}
    </span>
  );
}

function Avatar({ name, highlight = false, online = false, small = false }: { name: string; highlight?: boolean; online?: boolean; small?: boolean }) {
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
        {initials(name)}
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
