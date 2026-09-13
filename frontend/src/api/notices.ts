import { apiJson } from "./client";
import type { Category, PageResponse, PostSummary, PostTag } from "./types";

// 공지사항·게시판 목록 화면의 한 페이지 크기
export const LIST_PAGE_SIZE = 10;

const EMPTY_PAGE: PageResponse<PostSummary> = { content: [], page: 0, size: LIST_PAGE_SIZE, totalElements: 0, totalPages: 0 };

// 번호 페이지 목록(GET /api/posts/page). 고정글이 먼저, 그 다음 최신순. tag 를 주면 그 말머리 글만.
async function fetchPostPage(slug: string, page: number, size = LIST_PAGE_SIZE, tag?: PostTag): Promise<PageResponse<PostSummary>> {
  const categoryId = await fetchCategoryIdBySlug(slug);
  if (categoryId === null) return EMPTY_PAGE;
  const tagParam = tag ? `&tag=${tag}` : "";
  return apiJson<PageResponse<PostSummary>>(`/posts/page?categoryId=${categoryId}&page=${page}&size=${size}${tagParam}`);
}

// 공지사항 목록. tag 를 주면 공지 / 중요 / 이벤트 중 그 말머리만 (없으면 전체)
export function fetchNoticePage(page: number, tag?: PostTag, size?: number): Promise<PageResponse<PostSummary>> {
  return fetchPostPage(NOTICE_CATEGORY_SLUG, page, size, tag);
}

// 게시판은 일반게시판 / 익명게시판 탭으로 나뉘어 있어 말머리를 함께 넘긴다
export function fetchBoardPage(page: number, tag?: PostTag, size?: number): Promise<PageResponse<PostSummary>> {
  return fetchPostPage(BOARD_CATEGORY_SLUG, page, size, tag);
}

// 내 글(임시저장 포함, 임시저장이 먼저). 로그인 필요.
export function fetchMyPostsPage(page: number, size = LIST_PAGE_SIZE): Promise<PageResponse<PostSummary>> {
  return apiJson<PageResponse<PostSummary>>(`/posts/my?page=${page}&size=${size}`);
}

// 공지사항 카테고리. 공지는 공지사항 목록에서만 쓰고 게시판과 섞이지 않는다.
export const NOTICE_CATEGORY_SLUG = "notice";
// 인트라넷 게시판 글이 들어가는 카테고리. 공지(notice)와 분리해 두 목록이 섞이지 않게 한다.
export const BOARD_CATEGORY_SLUG = "employee-board";

// 카테고리 ID는 DB마다 달라질 수 있어 slug로 찾는다 (공지사항은 slug="notice", 게시판은 slug="employee-board").
export async function fetchCategoryIdBySlug(slug: string): Promise<number | null> {
  const categories = await apiJson<Category[]>("/categories");
  return categories.find((category) => category.slug === slug)?.id ?? null;
}

export async function fetchNoticeCategoryId(): Promise<number | null> {
  return fetchCategoryIdBySlug(NOTICE_CATEGORY_SLUG);
}

// 게시판 미리보기(인트라넷 메인). 말머리별로 앞에서 size 개: 고정글 먼저, 그 다음 최신순.
export async function fetchBoardPosts(size: number, tag?: PostTag): Promise<PostSummary[]> {
  return (await fetchPostPage(BOARD_CATEGORY_SLUG, 0, size, tag)).content;
}

export async function fetchNotices(size?: number): Promise<PostSummary[]> {
  const categoryId = await fetchNoticeCategoryId();
  if (categoryId === null) return [];
  const sizeParam = size ? `&size=${size}` : "";
  return apiJson<PostSummary[]>(`/posts?categoryId=${categoryId}${sizeParam}`);
}
