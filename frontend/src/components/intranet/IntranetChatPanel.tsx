import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../../api/client";
import { LogoLoader } from "../LogoLoader";
import {
  fetchChatUsers,
  fetchMessages,
  fetchRooms,
  formatMessageTime,
  formatPresence,
  openDirectRoom,
  sendMessage,
  type ChatMessage,
  type ChatRoomSummary,
  type ChatUser,
} from "../../api/messenger";

// 방 목록·방 안 화면을 몇 초마다 새로 읽는 간격. 테스트에서는 크게 줘서 끈다.
const DEFAULT_ROOMS_POLL_MS = 5000;
const DEFAULT_MESSAGES_POLL_MS = 3000;

const mutedText: CSSProperties = { fontSize: 12, color: "var(--color-text-muted)" };
const iconButton: CSSProperties = { border: "none", background: "transparent", color: "var(--color-text-muted)", fontSize: 18, cursor: "pointer", lineHeight: 1, padding: 4 };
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
}: {
  roomsPollMs?: number;
  messagesPollMs?: number;
  // 방 목록을 읽을 때마다 안 읽은 총합을 알려 준다 (버튼 배지용)
  onUnreadChange?: (count: number) => void;
}) {
  const [rooms, setRooms] = useState<ChatRoomSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openRoom, setOpenRoom] = useState<ChatRoomSummary | null>(null);
  const [picking, setPicking] = useState(false);
  const [users, setUsers] = useState<ChatUser[] | null>(null);

  // 목록 화면일 때만 주기적으로 갱신한다 (방 안에서는 메시지 폴링이 대신한다).
  // 방에서 목록으로 돌아올 때(openRoom → null)도 이 effect 가 다시 돌아 목록을 새로 읽는다.
  useEffect(() => {
    if (openRoom) return;
    let cancelled = false;
    const load = () =>
      fetchRooms()
        .then((list) => {
          if (cancelled) return;
          setRooms(list);
          setError(null);
          onUnreadChange?.(list.reduce((sum, room) => sum + room.unreadCount, 0));
        })
        .catch((err) => !cancelled && setError(errorMessage(err, "대화 목록을 불러오지 못했습니다.")));
    void load();
    const timer = window.setInterval(() => void load(), roomsPollMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [openRoom, onUnreadChange, roomsPollMs]);

  async function startPicking() {
    setPicking(true);
    if (users === null) {
      try {
        setUsers(await fetchChatUsers());
      } catch (err) {
        setError(errorMessage(err, "직원 목록을 불러오지 못했습니다."));
      }
    }
  }

  async function pickUser(user: ChatUser) {
    try {
      const room = await openDirectRoom(user.id);
      setPicking(false);
      setOpenRoom(room);
    } catch (err) {
      setError(errorMessage(err, "대화방을 열지 못했습니다."));
    }
  }

  if (openRoom) {
    return (
      <RoomView
        room={openRoom}
        pollMs={messagesPollMs}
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
          <button type="button" onClick={() => setPicking(false)} style={{ ...iconButton, fontSize: 13 }}>
            목록으로
          </button>
        ) : (
          <button type="button" onClick={() => void startPicking()} style={{ ...iconButton, fontSize: 13, color: "var(--color-primary)", fontWeight: 600 }}>
            + 새 대화
          </button>
        )}
      </div>
      {error && <p style={{ margin: 0, padding: "8px 14px", fontSize: 12, color: "var(--color-danger)" }}>{error}</p>}

      <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
        {picking ? (
          users === null ? (
            <LogoLoader size={28} style={{ padding: "28px 0" }} />
          ) : users.length === 0 ? (
            <p style={{ ...mutedText, padding: 14 }}>대화할 수 있는 동료가 없습니다.</p>
          ) : (
            users.map((user) => (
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
        ) : (
          rooms.map((room) => (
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

function RoomView({ room, pollMs, onBack }: { room: ChatRoomSummary; pollMs: number; onBack: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // 마지막으로 받은 메시지 id. 폴링은 이 뒤의 것만 물어본다
  const lastIdRef = useRef<number | null>(null);

  const append = useCallback((incoming: ChatMessage[]) => {
    if (incoming.length === 0) return;
    setMessages((current) => {
      const known = new Set((current ?? []).map((m) => m.id));
      const fresh = incoming.filter((m) => !known.has(m.id));
      return fresh.length === 0 ? current : [...(current ?? []), ...fresh];
    });
    lastIdRef.current = Math.max(lastIdRef.current ?? 0, ...incoming.map((m) => m.id));
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchMessages(room.id)
      .then((list) => {
        if (cancelled) return;
        setMessages(list);
        lastIdRef.current = list.length > 0 ? list[list.length - 1].id : 0;
        setError(null);
      })
      .catch((err) => !cancelled && setError(errorMessage(err, "메시지를 불러오지 못했습니다.")));
    const timer = window.setInterval(() => {
      if (lastIdRef.current === null) return;
      fetchMessages(room.id, lastIdRef.current)
        .then((list) => !cancelled && append(list))
        .catch(() => {
          // 잠깐의 네트워크 문제는 다음 폴링에서 회복된다
        });
    }, pollMs);
    inputRef.current?.focus();
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [room.id, pollMs, append]);

  // 새 메시지가 오면 맨 아래로
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      const sent = await sendMessage(room.id, content);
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

      <div ref={listRef} style={{ flex: 1, overflowY: "auto", minHeight: 0, padding: 12, display: "flex", flexDirection: "column", gap: 8 }} aria-live="polite">
        {messages === null && !error && <LogoLoader size={28} style={{ padding: "28px 0" }} />}
        {messages !== null && messages.length === 0 && <p style={{ ...mutedText, textAlign: "center" }}>첫 메시지를 보내 보세요.</p>}
        {messages?.map((message, index) => {
          const previous = messages[index - 1];
          const showName = !message.mine && (!previous || previous.senderId !== message.senderId);
          if (message.noticePostId !== null) {
            // 공지 게시 알림: 누가 보냈든 가로를 꽉 채운 카드로 제목·요약·시간·작성자를 보여주고, 공지 상세(인트라넷 경로)로 이어진다.
            // 공지가 삭제됐으면 링크 없이 흐리게 "삭제된 공지"로 남긴다.
            const title = message.content.replace(/^📢 새 공지: /, "");
            const cardStyle: CSSProperties = {
              display: "flex",
              flexDirection: "column",
              gap: 4,
              width: "100%",
              boxSizing: "border-box",
              padding: "10px 14px",
              borderRadius: 12,
              border: `1px solid ${message.noticeDeleted ? "var(--color-border)" : "var(--color-primary)"}`,
              backgroundColor: message.noticeDeleted ? "var(--color-button-bg)" : "color-mix(in srgb, var(--color-primary) 8%, var(--color-surface))",
              color: "var(--color-text)",
              textDecoration: "none",
              opacity: message.noticeDeleted ? 0.7 : 1,
            };
            const body = (
              <>
                <span style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.4, wordBreak: "break-word", textDecoration: message.noticeDeleted ? "line-through" : "none" }}>📢 {title}</span>
                {message.noticeDeleted ? (
                  <span style={mutedText}>삭제된 공지입니다</span>
                ) : (
                  message.noticeSummary && <span style={{ fontSize: 13, lineHeight: 1.5, color: "var(--color-text)", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{message.noticeSummary}</span>
                )}
                <span style={mutedText}>
                  {formatMessageTime(message.createdAt)} · {message.senderName}
                </span>
              </>
            );
            return message.noticeDeleted ? (
              <div key={message.id} style={cardStyle} aria-label={`삭제된 공지: ${title}`}>
                {body}
              </div>
            ) : (
              <Link key={message.id} to={`/board/${message.noticePostId}`} aria-label={`공지 보기: ${title}`} style={cardStyle}>
                {body}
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
                  {message.content}
                </span>
                <span style={{ ...mutedText, fontSize: 10, flexShrink: 0 }}>{formatMessageTime(message.createdAt)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {error && <p style={{ margin: 0, padding: "4px 12px", fontSize: 12, color: "var(--color-danger)" }}>{error}</p>}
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

export function UnreadBadge({ count }: { count: number }) {
  return (
    <span
      style={{
        minWidth: 18,
        height: 18,
        padding: "0 5px",
        borderRadius: 999,
        backgroundColor: "var(--color-danger)",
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
