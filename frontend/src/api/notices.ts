import { apiJson } from "./client";
import type { Category, PostSummary } from "./types";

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

export async function fetchBoardPosts(size?: number): Promise<PostSummary[]> {
  const categoryId = await fetchCategoryIdBySlug(BOARD_CATEGORY_SLUG);
  if (categoryId === null) return [];
  const sizeParam = size ? `&size=${size}` : "";
  return apiJson<PostSummary[]>(`/posts?categoryId=${categoryId}${sizeParam}`);
}

export async function fetchNotices(size?: number): Promise<PostSummary[]> {
  const categoryId = await fetchNoticeCategoryId();
  if (categoryId === null) return [];
  const sizeParam = size ? `&size=${size}` : "";
  return apiJson<PostSummary[]>(`/posts?categoryId=${categoryId}${sizeParam}`);
}
