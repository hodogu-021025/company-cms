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
export function reconcileMessages(current: ChatMessage[], latest: ChatMessage[]): ChatMessage[] {
  if (latest.length === 0) return current.length === 0 ? current : [];
  const windowStart = latest[0].id;
  return [...current.filter((m) => m.id < windowStart), ...latest];
}

export async function fetchUnreadCount(): Promise<number> {
  const { unread } = await apiJson<{ unread: number }>("/intranet/chat/unread");
  return unread;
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
