// 인트라넷 왼쪽 고정 카드 묶음(알림·오늘 할 일)의 너비.
// 카드 오른쪽 끝이 본문 시작점에서 STACK_LEFT 만큼 떨어지도록 늘린다 (왼쪽 여백과 같은 간격).
// 화면마다 본문 너비가 달라(640~1080px) 고정값 대신 지금 보이는 본문의 시작 위치로 계산한다.
export const STACK_LEFT = 20;
export const STACK_MIN_WIDTH = 272;
// 아주 넓은 모니터에서 카드가 지나치게 넓어지지 않게 한다
export const STACK_MAX_WIDTH = 560;

export function stackWidthFor(contentLeft: number): number {
  const fit = Math.floor(contentLeft - STACK_LEFT * 2);
  return Math.min(STACK_MAX_WIDTH, Math.max(STACK_MIN_WIDTH, fit));
}
