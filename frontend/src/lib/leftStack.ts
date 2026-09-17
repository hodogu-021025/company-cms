import { useSyncExternalStore } from "react";

// 카드 묶음이 보이는 최소 화면 너비. index.css 의 .today-stack 미디어 쿼리(1560px)와 같은 값이어야 한다.
// 이보다 좁으면 CSS 가 묶음을 숨기므로, 카드들을 아예 그리지 않아 숨겨진 채로 서버를 부르지 않게 한다
export const STACK_MEDIA_QUERY = "(min-width: 1560px)";

let stackMedia: MediaQueryList | null | undefined;
function stackMediaQuery(): MediaQueryList | null {
  if (stackMedia === undefined) {
    // 테스트 환경(jsdom)에는 matchMedia 가 없다 → 늘 보이는 것으로 본다
    stackMedia = typeof window.matchMedia === "function" ? window.matchMedia(STACK_MEDIA_QUERY) : null;
  }
  return stackMedia;
}
function subscribeStackMedia(onChange: () => void): () => void {
  const mq = stackMediaQuery();
  if (!mq || typeof mq.addEventListener !== "function") return () => {};
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
function stackShownNow(): boolean {
  return stackMediaQuery()?.matches ?? true;
}

// 지금 화면 너비에서 왼쪽 카드 묶음이 보이는지. 창 크기가 바뀌면 다시 그린다
export function useLeftStackShown(): boolean {
  return useSyncExternalStore(subscribeStackMedia, stackShownNow, () => true);
}

// 테스트에서 matchMedia 를 바꿔 끼운 뒤 다시 읽게 한다
export function resetLeftStackMedia(): void {
  stackMedia = undefined;
}

// 인트라넷 왼쪽 고정 카드 묶음(알림·오늘 할 일)의 너비.
// 카드 오른쪽 끝이 본문 시작점에서 STACK_LEFT 만큼 떨어지도록 늘린다 (왼쪽 여백과 같은 간격).
// 화면마다 본문 너비가 달라(640~1080px) 고정값 대신 지금 보이는 본문의 시작 위치로 계산한다.
export const STACK_LEFT = 20;
export const STACK_MIN_WIDTH = 272;
// 아주 넓은 모니터에서 카드가 지나치게 넓어지지 않게 한다
export const STACK_MAX_WIDTH = 560;

// 최소 너비로 놓아도 본문과 STACK_LEFT 만큼 떨어지는지. 아니면 카드 묶음을 숨겨 본문을 덮지 않게 한다
export function stackFits(contentLeft: number): boolean {
  return contentLeft - STACK_LEFT * 2 >= STACK_MIN_WIDTH;
}

export function stackWidthFor(contentLeft: number): number {
  const fit = Math.floor(contentLeft - STACK_LEFT * 2);
  return Math.min(STACK_MAX_WIDTH, Math.max(STACK_MIN_WIDTH, fit));
}

// 카드 묶음의 위 끝(index.css 의 .today-stack top). 헤더 73px + 본문 위 여백 32px
export const STACK_TOP = 105;
// 본문이 아주 짧아도 카드 세 장이 들어갈 만큼은 둔다
export const STACK_MIN_HEIGHT = 240;

// 묶음의 아래 끝을 본문 아래 끝에 맞춘 높이. 본문이 화면보다 길면 화면 아래에서 STACK_LEFT 만큼 띄운 곳까지만
// (묶음은 화면에 고정돼 있어 그 아래로는 보이지 않는다). 스크롤해서 본문 끝이 올라오면 그때 그 끝에 맞춘다
export function stackHeightFor(contentBottom: number, viewportHeight: number): number {
  const bottom = Math.min(contentBottom, viewportHeight - STACK_LEFT);
  return Math.max(STACK_MIN_HEIGHT, Math.floor(bottom - STACK_TOP));
}
