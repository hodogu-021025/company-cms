// URL 의 ?page= (사람용 1부터) ↔ 컴포넌트·API 의 0부터 번호를 오가는 도우미.
// 문의·공지·게시글 등 목록 페이지가 공통으로 쓴다.
export function pageFromSearch(value: string | null): number {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n >= 1 ? n - 1 : 0;
}
