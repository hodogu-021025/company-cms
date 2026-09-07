export interface CurrentUser {
  userId: number;
  username: string;
  roles: string[];
}

export type CategoryAccessLevel = "PUBLIC" | "EMPLOYEE" | "ADMIN";

export interface Category {
  id: number;
  name: string;
  slug: string;
  accessLevel: CategoryAccessLevel;
  active: boolean;
  sortOrder: number;
}

export type PostStatus = "DRAFT" | "PUBLISHED";

export interface PostSummary {
  id: number;
  title: string;
  summary: string | null;
  viewCount: number;
  pinned: boolean;
  publishedAt: string | null;
  categoryName: string;
  categoryAccessLevel: CategoryAccessLevel;
  authorName: string;
}
