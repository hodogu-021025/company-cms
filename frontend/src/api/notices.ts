import { apiJson } from "./client";
import type { Category, PostSummary } from "./types";

const NOTICE_CATEGORY_SLUG = "notice";

// 카테고리 ID는 DB마다 달라질 수 있어 slug로 찾는다 (공지사항 카테고리는 slug="notice"로 생성해둠).
export async function fetchNoticeCategoryId(): Promise<number | null> {
  const categories = await apiJson<Category[]>("/categories");
  return categories.find((category) => category.slug === NOTICE_CATEGORY_SLUG)?.id ?? null;
}

export async function fetchNotices(size?: number): Promise<PostSummary[]> {
  const categoryId = await fetchNoticeCategoryId();
  if (categoryId === null) return [];
  const sizeParam = size ? `&size=${size}` : "";
  return apiJson<PostSummary[]>(`/posts?categoryId=${categoryId}${sizeParam}`);
}
