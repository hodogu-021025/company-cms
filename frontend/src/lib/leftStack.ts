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
// 본문 시작점은 인트라넷 화면의 공통 본문 폭으로 계산한다 (intranetContentLeft).
export const STACK_LEFT = 20;
export const STACK_MIN_WIDTH = 272;
// 아주 넓은 모니터에서 카드가 지나치게 넓어지지 않게 한다
export const STACK_MAX_WIDTH = 560;

// 인트라넷 화면은 모두 본문 최대 폭 1080px, 좌우 여백 24px 로 맞춘다 (페이지마다 폭이 다르면 카드 크기가 오락가락했다).
// 카드 묶음은 실제 본문을 재지 않고 이 값으로 본문 시작점을 계산해, 페이지를 옮기는 중(본문이 아직 없을 때)에도 크기가 그대로다
export const INTRANET_CONTENT_WIDTH = 1080;
export const INTRANET_CONTENT_PADDING = 24;

// 화면(스크롤바 뺀) 너비에서 인트라넷 본문 내용이 시작하는 x 좌표
export function intranetContentLeft(viewportWidth: number): number {
  return Math.max(0, (viewportWidth - INTRANET_CONTENT_WIDTH) / 2) + INTRANET_CONTENT_PADDING;
}

// 최소 너비로 놓아도 본문과 STACK_LEFT 만큼 떨어지는지. 아니면 카드 묶음을 숨겨 본문을 덮지 않게 한다
export function stackFits(contentLeft: number): boolean {
  return contentLeft - STACK_LEFT * 2 >= STACK_MIN_WIDTH;
}

export function stackWidthFor(contentLeft: number): number {
  const fit = Math.floor(contentLeft - STACK_LEFT * 2);
  return Math.min(STACK_MAX_WIDTH, Math.max(STACK_MIN_WIDTH, fit));
}

// 카드 묶음의 기본 위 끝(index.css 의 .today-stack top). 헤더 73px + 인트라넷 메인의 본문 위 여백 32px
export const STACK_TOP = 105;

// 묶음의 위 끝을 지금 페이지 본문의 첫 줄(위 여백 안쪽)에 맞춘다. 본문 위 여백이 페이지마다 달라(32px, 40px) 실제 위치로 잰다.
// 스크롤해서 본문 첫 줄이 헤더 아래로 올라가면 기본 위치에 머문다 (묶음은 화면에 고정돼 있어 헤더를 덮지 않게)
export function stackTopFor(contentTop: number): number {
  return Math.max(STACK_TOP, Math.round(contentTop));
}
