import { apiJson, apiJsonIfChanged } from "./client";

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
  // 내가 목록 위쪽에 고정한 방인지 (서버 저장 — 어느 기기에서나 같다). 서버가 고정 순서까지 정렬해 준다
  pinned: boolean;
  // 상대가 STAR Bot(알림 봇)인 방. 읽기 전용이고 접속 표시 대신 "알림 봇" 을 보여준다
  bot: boolean;
}

// 안 읽은 메시지 수 (채팅 버튼 배지). 공지 알림은 채팅이 아니라 왼쪽 알림 카드로 간다
export interface UnreadCounts {
  messages: number;
}

export function unreadCountsOf(rooms: ChatRoomSummary[]): UnreadCounts {
  return { messages: rooms.reduce((sum, room) => sum + room.unreadCount, 0) };
}

// 메시지에 붙은 파일 하나. 다운로드는 인증이 필요한 API 경로라 <a href> 로 바로 못 받고 fetchBlob 을 거친다
export interface ChatAttachment {
  filename: string;
  size: number;
  contentType: string;
  downloadUrl: string;
}

export interface ChatMessage {
  id: number;
  roomId: number;
  senderId: number | null;
  senderName: string;
  content: string;
  createdAt: string;
  mine: boolean;
  // 붙은 파일 (없으면 null)
  attachment: ChatAttachment | null;
  // 보낸 사람이 고친 시각 (안 고쳤으면 null). 있으면 시간 옆에 "수정됨"
  editedAt: string | null;
  // 소프트 삭제된 메시지. 본문 대신 "삭제된 메시지입니다" 를 그리고 메뉴·첨부가 없다
  deleted: boolean;
  // 답장이면 원본의 요약 (원본이 지워졌으면 null). 말풍선 위에 인용으로 그린다
  replyTo: ReplyPreview | null;
  // 이 메시지를 아직 읽지 않은 다른 참여자 수. 내 메시지 옆에 숫자로 보이고, 모두 읽으면 사라진다
  unreadBy: number;
}

export interface ReplyPreview {
  id: number;
  senderName: string;
  content: string;
  deleted: boolean;
}

export function isImageAttachment(attachment: ChatAttachment): boolean {
  return attachment.contentType.startsWith("image/");
}

// 파일만 보낼 때 서버가 본문에 넣는 "📎 파일명" 은 화면에서 따로 적지 않는다 (파일 칩에 이름이 이미 있다)
export function attachmentCaption(message: ChatMessage): string | null {
  if (!message.attachment) return message.content;
  return message.content === `📎 ${message.attachment.filename}` ? null : message.content;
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

// 대화방 상단 고정 켜기/끄기 (참여자별 설정, 서버 저장)
export function setRoomPinned(roomId: number, pinned: boolean): Promise<void> {
  return apiJson<void>(`/intranet/chat/rooms/${roomId}/pin`, { method: pinned ? "POST" : "DELETE" });
}

export function fetchChatUsers(): Promise<ChatUser[]> {
  return apiJson<ChatUser[]>("/intranet/chat/users");
}

// after 를 주면 그 id 뒤에 온 메시지만(폴링), 없으면 최근 메시지
// 방마다 마지막으로 받은 메시지 창의 ETag. 다음 폴링에 If-None-Match 로 보내면 바뀐 게 없을 때 서버가 본문 없이 304 로 답하고,
// 그때는 null 을 돌려준다(화면을 그대로 두면 된다). 로그아웃 등으로 채팅 캐시를 비울 때 함께 비운다.
const messageEtags = new Map<number, string>();

// 메시지 수정은 보낸 지 5분 안에만 (서버도 같은 기준으로 거절한다). 삭제는 제한 없음
export const EDIT_WINDOW_MS = 5 * 60 * 1000;

export function canEditMessage(message: ChatMessage, now = Date.now()): boolean {
  return message.mine && !message.deleted && now - new Date(message.createdAt).getTime() < EDIT_WINDOW_MS;
}

export function clearMessageEtags() {
  messageEtags.clear();
}

export async function fetchMessages(roomId: number): Promise<ChatMessage[] | null> {
  const result = await apiJsonIfChanged<ChatMessage[]>(`/intranet/chat/rooms/${roomId}/messages`, messageEtags.get(roomId) ?? null);
  if (result === null) return null;
  if (result.etag) messageEtags.set(roomId, result.etag);
  else messageEtags.delete(roomId);
  return result.body;
}

// 한 번에 받는 이전 메시지 수 (서버의 INITIAL_MESSAGES 와 같다). 이보다 적게 오면 더 오래된 메시지가 없다
export const OLDER_PAGE = 50;

// beforeId 앞의 오래된 메시지 한 페이지(오래된 순). 방을 위로 올려 이전 대화를 더 볼 때. 읽은 위치는 건드리지 않는다
export function fetchOlderMessages(roomId: number, beforeId: number): Promise<ChatMessage[]> {
  return apiJson<ChatMessage[]>(`/intranet/chat/rooms/${roomId}/messages?before=${beforeId}`);
}

// 내가 보낸 메시지 고치기 / 지우기. 서버가 바뀐 메시지를 돌려준다 (삭제는 deleted=true 인 자리표시 메시지)
export function editMessage(messageId: number, content: string): Promise<ChatMessage> {
  return apiJson<ChatMessage>(`/intranet/chat/messages/${messageId}`, { method: "PATCH", body: JSON.stringify({ content }) });
}

export function deleteMessage(messageId: number): Promise<ChatMessage> {
  return apiJson<ChatMessage>(`/intranet/chat/messages/${messageId}`, { method: "DELETE" });
}

// replyToId 를 주면 그 메시지에 대한 답장으로 보낸다
export function sendMessage(roomId: number, content: string, replyToId: number | null = null): Promise<ChatMessage> {
  return apiJson<ChatMessage>(`/intranet/chat/rooms/${roomId}/messages`, { method: "POST", body: JSON.stringify({ content, replyToId }) });
}

// 방 안 검색: 본문에 단어가 든 메시지 (최신 순, 최대 50건). 삭제된 것과 공지 카드는 빠진다
export function searchMessages(roomId: number, query: string): Promise<ChatMessage[]> {
  return apiJson<ChatMessage[]>(`/intranet/chat/rooms/${roomId}/messages/search?q=${encodeURIComponent(query)}`);
}

// 파일을 붙여 보낸다. content 는 함께 적는 글로, 비워도 된다. replyToId 를 주면 그 메시지에 대한 답장이 된다
export function sendAttachment(roomId: number, file: File, content: string, replyToId: number | null = null): Promise<ChatMessage> {
  const form = new FormData();
  form.append("file", file);
  if (content.trim()) form.append("content", content.trim());
  if (replyToId !== null) form.append("replyToId", String(replyToId));
  return apiJson<ChatMessage>(`/intranet/chat/rooms/${roomId}/attachments`, { method: "POST", body: form });
}

// 화면에 있는 메시지 목록에 서버가 준 최근 창(latest)을 겹쳐 맞춘다. 창 범위(창의 첫 id 이후)에 있는 것은
// 서버 것으로 바꿔서 수정·삭제가 반영되고, 창보다 오래된 것은 그대로 둔다.
// 내용이 같으면 기존 배열을 그대로 돌려줘 React 가 다시 그리지 않게 한다 (3초마다 목록이 깜빡이거나 스크롤이 튀지 않도록).
// 서버 창보다 새 id 를 가진 화면의 메시지(방금 보내서 붙인 것으로, 응답이 창에 담기기 전에 출발한 폴링)는 남긴다.
// 창이 꽉 찼는데(windowSize 개) 화면과 겹치는 메시지가 하나도 없으면, 화면의 마지막 메시지와 창 사이에 받지 못한 메시지가
// 있을 수 있다 (숨긴 탭에서 창 크기보다 많이 쌓인 경우). 빈 구간을 이어 붙이지 않고 화면을 창으로 바꾼다 (위로 올리면 이전 메시지를 다시 받는다)
export function reconcileMessages(current: ChatMessage[], latest: ChatMessage[], windowSize = OLDER_PAGE): ChatMessage[] {
  if (latest.length === 0) return current.length === 0 ? current : [];
  const first = latest[0].id;
  const last = latest[latest.length - 1].id;
  const overlaps = current.some((m) => m.id >= first && m.id <= last);
  if (!overlaps && latest.length >= windowSize && current.some((m) => m.id < first)) return latest;
  const next = [...current.filter((m) => m.id < first), ...latest, ...current.filter((m) => m.id > last)];
  return sameMessages(current, next) ? current : next;
}

export function sameMessages(a: ChatMessage[], b: ChatMessage[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (m, i) =>
        m.id === b[i].id &&
        m.content === b[i].content &&
        m.editedAt === b[i].editedAt &&
        m.deleted === b[i].deleted &&
        // 상대가 읽어 숫자가 사라지거나, 답장 원본이 지워지면 다시 그려야 한다
        m.unreadBy === b[i].unreadBy &&
        sameReply(m.replyTo, b[i].replyTo),
    )
  );
}

function sameReply(a: ReplyPreview | null, b: ReplyPreview | null): boolean {
  if (a === null || b === null) return a === b;
  return a.id === b.id && a.content === b.content && a.deleted === b.deleted;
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
        r.otherLastSeenAt === o.otherLastSeenAt &&
        r.pinned === o.pinned
      );
    })
  );
}

export async function fetchUnreadCounts(): Promise<UnreadCounts> {
  const { messages } = await apiJson<{ unread: number; messages: number }>("/intranet/chat/unread");
  return { messages };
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
