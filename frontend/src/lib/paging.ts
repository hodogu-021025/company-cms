import { useSearchParams } from "react-router-dom";

// URL 의 ?page= (사람용 1부터) ↔ 컴포넌트·API 의 0부터 번호를 오가는 도우미.
// 문의·공지·게시글 등 목록 페이지가 공통으로 쓴다.
export function pageFromSearch(value: string | null): number {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n >= 1 ? n - 1 : 0;
}

// 목록 페이지 공용: 현재 페이지(0부터)를 URL(?page=, 1부터)에 두고, 바꾸면 맨 위로 부드럽게 올린다.
// 상세를 봤다가 뒤로 가도 같은 페이지로 돌아온다. 첫 페이지는 ?page= 없이 깨끗한 URL 로 둔다.
export function usePageParam(): { page: number; goToPage: (next: number) => void } {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = pageFromSearch(searchParams.get("page"));
  const goToPage = (next: number) => {
    setSearchParams((prev) => {
      if (next <= 0) prev.delete("page");
      else prev.set("page", String(next + 1));
      return prev;
    });
    // 동작 줄이기 설정이면 바로 이동한다
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return { page, goToPage };
}
