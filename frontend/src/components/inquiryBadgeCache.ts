// 문의 버튼 배지용 "답변 완료 문의 id" 기억. 화면을 옮길 때마다 서버를 다시 부르지 않고 이 시간 동안 쓴다.
// 답변은 관리자가 하루에 몇 번 다는 정도라 배지가 몇 분 늦게 떠도 괜찮고, 문의 화면에 들어가면 그때는 바로 다시 읽는다
export const COMPLETED_CACHE_MS = 5 * 60_000;

let cache: { userId: number; ids: number[]; fetchedAt: number } | null = null;

// 아직 유효한 기억이 있으면 그 목록, 없거나 다른 사람 것이거나 오래됐으면 null
export function cachedCompletedIds(userId: number): number[] | null {
  if (cache === null || cache.userId !== userId || Date.now() - cache.fetchedAt >= COMPLETED_CACHE_MS) return null;
  return cache.ids;
}

export function rememberCompletedIds(userId: number, ids: number[]): void {
  cache = { userId, ids, fetchedAt: Date.now() };
}

// 테스트에서 기억을 비운다
export function resetCompletedInquiriesCache(): void {
  cache = null;
}
