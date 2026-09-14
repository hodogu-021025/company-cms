import { clearMessageEtags, fetchChatUsers, fetchRooms, type ChatMessage, type ChatRoomSummary, type ChatUser } from "../../api/messenger";

// 채팅 패널은 닫으면 컴포넌트가 내려가므로, 마지막으로 본 방 목록·방별 메시지·직원 목록을 모듈에 남겨 두고
// 다시 열 때 그걸 먼저 그린 뒤 서버 값으로 바꾼다. 로딩 아이콘은 정말 처음 열 때만 보인다.
let roomsCache: ChatRoomSummary[] | null = null;
const messagesCache = new Map<number, ChatMessage[]>();
let roomsPrefetch: Promise<ChatRoomSummary[]> | null = null;

// 방 목록을 읽는다. 미리 받기가 진행 중이면 그 응답을 같이 쓴다 (누르기 직전에 시작된 요청과 겹쳐 보내지 않게).
export function loadRooms(): Promise<ChatRoomSummary[]> {
  return roomsPrefetch ?? fetchRooms();
}
let usersCache: ChatUser[] | null = null;
let usersCachedAt = 0;
let usersPrefetch: Promise<ChatUser[]> | null = null;
// 직원 목록(접속 상태 포함)은 이 시간 안에 받은 것이면 그대로 쓴다. 온라인 판정 창(2분)보다 짧아 표시가 크게 어긋나지 않는다.
const USERS_MAX_AGE_MS = 60_000;

export function getCachedChatUsers(): ChatUser[] | null {
  return usersCache;
}

// 직원 목록. 최근 것이 있으면 그걸 주고, 없거나 오래됐으면 한 번만 받아 온다 (겹치는 요청은 합친다).
export function loadChatUsers(): Promise<ChatUser[]> {
  if (usersCache !== null && Date.now() - usersCachedAt < USERS_MAX_AGE_MS) return Promise.resolve(usersCache);
  if (usersPrefetch === null) {
    usersPrefetch = fetchChatUsers()
      .then((list) => {
        usersCache = list;
        usersCachedAt = Date.now();
        return list;
      })
      .finally(() => {
        usersPrefetch = null;
      });
  }
  return usersPrefetch;
}

export function getCachedRooms(): ChatRoomSummary[] | null {
  return roomsCache;
}

export function setCachedRooms(rooms: ChatRoomSummary[]) {
  roomsCache = rooms;
}

export function getCachedMessages(roomId: number): ChatMessage[] | null {
  return messagesCache.get(roomId) ?? null;
}

export function setCachedMessages(roomId: number, messages: ChatMessage[]) {
  messagesCache.set(roomId, messages);
}

// 버튼에 마우스를 올리거나 누르는 순간 방 목록을 미리 받아 두면, 패널이 열릴 때 이미 도착해 있다.
export function prefetchRooms(): Promise<void> {
  if (roomsCache !== null) return Promise.resolve();
  if (roomsPrefetch !== null) return roomsPrefetch.then(() => undefined, () => undefined);
  const request = fetchRooms()
    .then((list) => {
      // 그 사이 패널이 열려 정식으로 받은 값이 있으면 그것이 더 새것이므로 덮지 않는다
      if (roomsCache === null) roomsCache = list;
      return list;
    })
    .finally(() => {
      roomsPrefetch = null;
    });
  roomsPrefetch = request;
  // 미리 받기 실패는 조용히 넘긴다. 패널이 열리면 정식으로 다시 읽는다
  return request.then(() => undefined, () => undefined);
}

// 테스트에서 캐시를 비울 때
export function resetChatCaches() {
  roomsCache = null;
  messagesCache.clear();
  clearMessageEtags(); // 캐시 없이 ETag 만 남으면 304 를 받고도 그릴 게 없어진다
  roomsPrefetch = null;
  usersCache = null;
  usersCachedAt = 0;
  usersPrefetch = null;
}
