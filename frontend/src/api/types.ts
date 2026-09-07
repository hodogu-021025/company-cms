export interface CurrentUser {
  userId: number;
  username: string;
  roles: string[];
}

export function isAdmin(user: CurrentUser | null): boolean {
  return user !== null && user.roles.includes("ROLE_ADMIN");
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

export type InquiryStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED";

export interface InquirySummary {
  id: number;
  inquirerName: string;
  subject: string;
  status: InquiryStatus;
  assignedUserId: number | null;
  assignedUserName: string | null;
  createdAt: string;
}

export interface UserSummary {
  id: number;
  username: string;
  fullName: string;
  email: string;
  department: string;
  status: string;
  roles: string[];
}
