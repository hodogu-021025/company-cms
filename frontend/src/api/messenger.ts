import { apiJson } from "./client";

// 사내 채팅 API (/api/intranet/chat, 직원 이상). 실시간 연결 대신 화면이 몇 초마다 새 메시지를 물어본다(폴링).
export type ChatRoomType = "COMPANY" | "DIRECT";

export interface ChatRoomSummary {
  id: number;
  type: ChatRoomType;
  // 전체 방 이름 또는 1:1 상대 이름
  name: string;
  otherUserId: number | null;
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
}

export interface ChatUser {
  id: number;
  fullName: string;
  department: string | null;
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

export async function fetchUnreadCount(): Promise<number> {
  const { unread } = await apiJson<{ unread: number }>("/intranet/chat/unread");
  return unread;
}

// "오후 2:05" 처럼 짧은 시각. 오늘이 아니면 날짜도 붙인다.
export function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
  const today = new Date();
  const sameDay = date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate();
  return sameDay ? time : `${date.getMonth() + 1}/${date.getDate()} ${time}`;
}
