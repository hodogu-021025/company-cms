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
  // 구독을 시작하거나 플랜·결제 주기를 바꾼 시각 (미구독이면 null). 마이페이지의 구독 시작일·다음 결제 예정일
  subscribedAt?: string | null;
  // 이번 이용 기간 끝 = 다음 결제(자동 갱신) 예정 시각 (미구독이면 null)
  subscriptionEndsAt?: string | null;
  // 부서 (없으면 null). 인트라넷 홈의 팀 공지 칸이 부서 미배정을 따로 알린다
  department?: string | null;
}

export type SubscriptionPlan = "FREE" | "LITE" | "PRO" | "SUPER";
export type BillingCycle = "MONTHLY" | "YEARLY";

export function isAdmin(user: CurrentUser | null): boolean {
  return user !== null && user.roles.includes("ROLE_ADMIN");
}

export function isEmployee(user: CurrentUser | null): boolean {
  return user !== null && (user.roles.includes("ROLE_EMPLOYEE") || user.roles.includes("ROLE_ADMIN"));
}

// 팀장: 같은 부서 직원의 휴가를 1차 승인한다 (직원 권한에 더해 붙는다)
export function isManager(user: CurrentUser | null): boolean {
  return user !== null && user.roles.includes("ROLE_MANAGER");
}

export function isMember(user: CurrentUser | null): boolean {
  return user !== null && user.roles.includes("ROLE_MEMBER");
}

// 구독(결제·해지)을 하는 고객 계정: 회원이면서 직원·팀장·관리자가 아닌 계정. 회원이 직원으로 바뀌어도 ROLE_MEMBER 는
// 남으므로 isMember 만 보면 직원에게도 구독 버튼이 나왔다 (서버 BillingController.assertCustomer 와 같은 기준)
export function isCustomer(user: CurrentUser | null): boolean {
  return isMember(user) && !isEmployee(user) && !isManager(user);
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

// 세부 카테고리(말머리). 공지: NOTICE/IMPORTANT/EVENT, 게시판: GENERAL/ANONYMOUS (data/postTags.ts 에 표시 정보)
export type PostTag = "NOTICE" | "IMPORTANT" | "EVENT" | "GENERAL" | "ANONYMOUS";

export interface PostSummary {
  id: number;
  title: string;
  tag: PostTag;
  // 팀 공지의 부서 이름. 전체 공지·게시판 글은 null
  team: string | null;
  summary: string | null;
  viewCount: number;
  pinned: boolean;
  publishedAt: string | null;
  categoryName: string;
  categoryAccessLevel: CategoryAccessLevel;
  authorName: string;
  // 로그인한 사용자가 아직 열어 보지 않은 최근 글 (목록의 N 표시). 비회원에게는 항상 false
  unread: boolean;
  // 지우지 않은 댓글 수 (답글 포함). 목록 제목 뒤에 "[3]"으로 보인다
  commentCount: number;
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
  tag: PostTag;
  // 팀 공지의 부서 이름 (전체 공지·게시판 글은 null)
  team: string | null;
  content: string;
  summary: string | null;
  viewCount: number;
  pinned: boolean;
  status: PostStatus;
  publishedAt: string | null;
  categoryId: number;
  categorySlug: string;
  categoryName: string;
  // 익명게시판 글은 본인·관리자가 아니면 null / "익명"
  authorId: number | null;
  authorName: string;
  attachments: AttachmentResponse[];
}

export type InquiryStatus = "PENDING" | "COMPLETED";

// 번호 기반 페이지 응답(백엔드 PageResponse). 문의·공지·게시글 등 목록이면 어디서나 같은 모양을 쓴다.
export interface PageResponse<T> {
  content: T[];
  // 0부터 시작
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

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
  phoneNumber: string | null;
  department: string;
  status: string;
  roles: string[];
  // 지금 이메일 주소로 인증을 마쳤는지 (계정 관리의 아이디 옆 체크 표시)
  emailVerified: boolean;
}
