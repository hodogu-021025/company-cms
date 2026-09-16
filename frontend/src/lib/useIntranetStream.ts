import { useEffect, useRef, useSyncExternalStore } from "react";
import { intranetStream, onChatChanged, type StreamStatus } from "./intranetStream";

// 실시간 연결이 붙어 있을 때의 대비 폴링 간격 (docs/sse-migration.md D8).
// 조용히 죽은 연결은 이제 유지 신호(alive)가 끊기는 것으로 약 80초 안에 알아채고 다시 붙는다. 그래서 이 폴링은
// 그 감지마저 실패한 경우의 마지막 안전망이고, 간격을 길게 잡는다. 끊기면 각 화면의 원래 간격으로 돌아가고,
// 다시 붙는 순간 전체를 한 번 다시 읽으므로 그사이 놓친 변화도 메워진다
export const STREAM_FALLBACK_CHAT_POLL_MS = 10 * 60_000;
export const STREAM_FALLBACK_NOTIFICATION_REFRESH_MS = 20 * 60_000;

// 조건이 맞는 동안 탭의 실시간 연결을 연다. 계정이 바뀌면 닫고 새 계정으로 다시 연다
export function useIntranetStreamConnection(enabled: boolean, userId: number | null): void {
  useEffect(() => {
    if (!enabled || userId === null) return;
    intranetStream.start();
    return () => intranetStream.stop();
  }, [enabled, userId]);
}

export function useIntranetStreamStatus(): StreamStatus {
  return useSyncExternalStore(intranetStream.subscribe, intranetStream.getStatus);
}

export function useStreamConnected(): boolean {
  return useIntranetStreamStatus() === "open";
}

// chat-changed 창 이벤트를 듣는다. listener 는 ref 로 들고 있어 매 렌더 새 함수를 넘겨도 다시 구독하지 않는다
export function useChatChanged(listener: (roomIds: number[]) => void, enabled = true): void {
  const listenerRef = useRef(listener);
  useEffect(() => {
    listenerRef.current = listener;
  });
  useEffect(() => {
    if (!enabled) return;
    return onChatChanged((roomIds) => listenerRef.current(roomIds));
  }, [enabled]);
}
