import { apiJson } from "./client";

// 사내 채팅 API (/api/intranet/chat, 직원 이상). 실시간 연결 대신 화면이 몇 초마다 새 메시지를 물어본다(폴링).
export type ChatRoomType = "COMPANY" | "DIRECT";

export interface ChatRoomSummary {
  id: number;
  type: ChatRoomType;
  // 전체 방 이름 또는 1:1 상대 이름
  name: string;
  otherUserId: number | null;
  // 1:1 방 상대의 접속 상태 (전체 방은 false / null)
  otherOnline: boolean;
  otherLastSeenAt: string | null;
  lastMessage: string | null;
  lastSenderName: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  // unreadCount 가운데 공지 알림의 수 (버튼 배지를 일반/공지로 나눠 그릴 때)
  unreadNoticeCount: number;
}

// 안 읽은 수를 일반 메시지와 공지 알림으로 나눈 것 (채팅 버튼의 두 배지)
export interface UnreadCounts {
  messages: number;
  notices: number;
}

export function unreadCountsOf(rooms: ChatRoomSummary[]): UnreadCounts {
  const notices = rooms.reduce((sum, room) => sum + room.unreadNoticeCount, 0);
  const total = rooms.reduce((sum, room) => sum + room.unreadCount, 0);
  return { messages: total - notices, notices };
}

export interface ChatMessage {
  id: number;
  roomId: number;
  senderId: number | null;
  senderName: string;
  content: string;
  createdAt: string;
  mine: boolean;
  // 공지 알림 메시지면 공지 글 id 와 요약 (제목·요약·시간·작성자 카드로 그리고 공지 상세로 이어진다)
  noticePostId: number | null;
  noticeSummary: string | null;
}

export interface ChatUser {
  id: number;
  fullName: string;
  department: string | null;
  // 최근 몇 분 안에 채팅을 폴링했으면 온라인
  online: boolean;
  // 마지막 접속(채팅 폴링 또는 로그인). 한 번도 없으면 null
  lastSeenAt: string | null;
}

export function fetchRooms(): Promise<ChatRoomSummary[]> {
  return apiJson<ChatRoomSummary[]>("/intranet/chat/rooms");
}

export function openDirectRoom(userId: number): Promise<ChatRoomSummary> {
  return apiJson<ChatRoomSummary>("/intranet/chat/rooms/direct", { method: "POST", body: JSON.stringify({ userId }) });
}

export function fetchChatUsers(): Promise<ChatUser[]> {
  return apiJson<ChatUser[]>("/intranet/chat/users");
}

// after 를 주면 그 id 뒤에 온 메시지만(폴링), 없으면 최근 메시지
export function fetchMessages(roomId: number, after?: number): Promise<ChatMessage[]> {
  const query = after === undefined ? "" : `?after=${after}`;
  return apiJson<ChatMessage[]>(`/intranet/chat/rooms/${roomId}/messages${query}`);
}

export function sendMessage(roomId: number, content: string): Promise<ChatMessage> {
  return apiJson<ChatMessage>(`/intranet/chat/rooms/${roomId}/messages`, { method: "POST", body: JSON.stringify({ content }) });
}

// 화면에 있는 메시지 목록에 서버가 준 최근 창(latest)을 겹쳐 맞춘다. 창 범위(창의 첫 id 이후)에 있는 것은
// 서버 것으로 바꿔서 수정·삭제가 반영되고, 창보다 오래된 것은 그대로 둔다.
// 내용이 같으면 기존 배열을 그대로 돌려줘 React 가 다시 그리지 않게 한다 (3초마다 목록이 깜빡이거나 스크롤이 튀지 않도록).
// 서버 창보다 새 id 를 가진 화면의 메시지(방금 보내서 붙인 것으로, 응답이 창에 담기기 전에 출발한 폴링)는 남긴다.
export function reconcileMessages(current: ChatMessage[], latest: ChatMessage[]): ChatMessage[] {
  if (latest.length === 0) return current.length === 0 ? current : [];
  const first = latest[0].id;
  const last = latest[latest.length - 1].id;
  const next = [...current.filter((m) => m.id < first), ...latest, ...current.filter((m) => m.id > last)];
  return sameMessages(current, next) ? current : next;
}

export function sameMessages(a: ChatMessage[], b: ChatMessage[]): boolean {
  return a.length === b.length && a.every((m, i) => m.id === b[i].id && m.content === b[i].content && m.noticeSummary === b[i].noticeSummary);
}

// 방 목록도 같은 이유로 바뀐 게 없으면 기존 배열을 유지한다
export function sameRooms(a: ChatRoomSummary[], b: ChatRoomSummary[]): boolean {
  return (
    a.length === b.length &&
    a.every((r, i) => {
      const o = b[i];
      return (
        r.id === o.id &&
        r.name === o.name &&
        r.unreadCount === o.unreadCount &&
        r.lastMessage === o.lastMessage &&
        r.lastSenderName === o.lastSenderName &&
        r.lastMessageAt === o.lastMessageAt &&
        r.otherOnline === o.otherOnline &&
        r.otherLastSeenAt === o.otherLastSeenAt
      );
    })
  );
}

export async function fetchUnreadCounts(): Promise<UnreadCounts> {
  const { messages, notices } = await apiJson<{ unread: number; messages: number; notices: number }>("/intranet/chat/unread");
  return { messages, notices };
}

// 접속 상태 한 줄: 온라인이면 "온라인", 아니면 마지막 접속을 상대 시각으로.
// 24시간이 지나면 시간 대신 날짜(9/10, 해가 다르면 2025.12.31)로 적는다.
export function formatPresence(online: boolean, lastSeenAt: string | null, now: Date = new Date()): string {
  if (online) return "온라인";
  if (!lastSeenAt) return "접속 기록 없음";
  const seen = new Date(lastSeenAt);
  const minutes = Math.floor((now.getTime() - seen.getTime()) / 60000);
  if (minutes < 1) return "마지막 접속 방금 전";
  if (minutes < 60) return `마지막 접속 ${minutes}분 전`;
  if (minutes < 24 * 60) return `마지막 접속 ${Math.floor(minutes / 60)}시간 전`;
  const date = seen.getFullYear() === now.getFullYear() ? `${seen.getMonth() + 1}/${seen.getDate()}` : `${seen.getFullYear()}.${seen.getMonth() + 1}.${seen.getDate()}`;
  return `마지막 접속 ${date}`;
}

// "오후 2:05" 처럼 짧은 시각. 오늘이 아니면 날짜도 붙인다.
export function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
  const today = new Date();
  const sameDay = date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate();
  return sameDay ? time : `${date.getMonth() + 1}/${date.getDate()} ${time}`;
}

// 새 대화의 동료 목록 순서: 온라인인 사람이 먼저, 그다음 최근에 접속한 순, 접속 기록이 없는 사람은 끝. 같으면 이름순.
export function sortChatUsers(users: ChatUser[]): ChatUser[] {
  return [...users].sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1;
    const at = a.lastSeenAt ?? "";
    const bt = b.lastSeenAt ?? "";
    if (at !== bt) return at > bt ? -1 : 1;
    return a.fullName.localeCompare(b.fullName, "ko");
  });
}

// 이름 검색: 대소문자·앞뒤 공백을 무시하고 부분 일치. 검색어가 비면 전부 맞는 것으로 본다.
export function matchesName(query: string, ...names: (string | null | undefined)[]): boolean {
  const q = query.trim().toLowerCase();
  if (q === "") return true;
  return names.some((name) => (name ?? "").toLowerCase().includes(q));
}
