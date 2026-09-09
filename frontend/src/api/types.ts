export interface CurrentUser {
  userId: number;
  username: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  roles: string[];
  plan: SubscriptionPlan;
  billingCycle: BillingCycle;
  subscribed: boolean;
}

export type SubscriptionPlan = "FREE" | "LITE" | "PRO" | "SUPER";
export type BillingCycle = "MONTHLY" | "YEARLY";

export function isAdmin(user: CurrentUser | null): boolean {
  return user !== null && user.roles.includes("ROLE_ADMIN");
}

export function isEmployee(user: CurrentUser | null): boolean {
  return user !== null && (user.roles.includes("ROLE_EMPLOYEE") || user.roles.includes("ROLE_ADMIN"));
}

export function isMember(user: CurrentUser | null): boolean {
  return user !== null && user.roles.includes("ROLE_MEMBER");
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

export interface AttachmentResponse {
  id: number;
  originalFilename: string;
  downloadUrl: string;
  fileSize: number;
  contentType: string | null;
}

export interface PostDetailResponse {
  id: number;
  title: string;
  content: string;
  summary: string | null;
  viewCount: number;
  pinned: boolean;
  status: PostStatus;
  publishedAt: string | null;
  categoryId: number;
  categoryName: string;
  authorId: number;
  authorName: string;
  attachments: AttachmentResponse[];
}

export type InquiryStatus = "PENDING" | "COMPLETED";

export interface InquirySummary {
  id: number;
  inquirerName: string;
  subject: string;
  status: InquiryStatus;
  assignedUserId: number | null;
  assignedUserName: string | null;
  createdAt: string;
}

export interface InquiryAnswerResponse {
  id: number;
  authorId: number;
  authorName: string;
  answerContent: string;
  answeredAt: string;
}

export interface InquiryAttachmentResponse {
  id: number;
  originalFilename: string;
  downloadUrl: string;
  fileSize: number;
  contentType: string | null;
}

export interface InquiryDetailResponse {
  id: number;
  inquirerName: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: InquiryStatus;
  assignedUserId: number | null;
  assignedUserName: string | null;
  createdAt: string;
  answers: InquiryAnswerResponse[];
  attachments: InquiryAttachmentResponse[];
  isOwner: boolean;
  canDelete: boolean;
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
