import { apiJson } from "./client";
import type { PageResponse, PostSummary, PostTag } from "./types";

// 공지사항·게시판 목록 화면의 한 페이지 크기
export const LIST_PAGE_SIZE = 10;
// 글 본문 상한과 글 하나의 첨부 수 상한 (서버 Post.MAX_CONTENT_LENGTH, PostAttachmentService.MAX_ATTACHMENTS_PER_POST 와 같다)
export const POST_CONTENT_MAX = 20000;
export const MAX_POST_ATTACHMENTS = 10;

// 번호 페이지 목록(GET /api/posts/page). 고정글이 먼저, 그 다음 최신순. tag 를 주면 그 말머리 글만.
// 카테고리는 slug 로 바로 넘긴다 (id 를 알려고 /categories 를 먼저 부르지 않는다). 서버가 모르는 slug 면 빈 페이지를 준다
// 공지 범위 탭: 전체 공지(all)만 / 팀 공지(team)만. 없으면 볼 수 있는 것 전부 (팀 공지는 서버가 직원에게만 준다: 모든 팀 것)
export type NoticeScope = "all" | "team";

// q 를 주면 제목·본문에 그 말이 든 글만 (최신순, 고정글 우선 없음)
function fetchPostPage(slug: string, page: number, size = LIST_PAGE_SIZE, tag?: PostTag, scope?: NoticeScope, team?: string, q?: string): Promise<PageResponse<PostSummary>> {
  const tagParam = tag ? `&tag=${tag}` : "";
  const scopeParam = scope ? `&scope=${scope}` : "";
  const teamParam = team ? `&team=${encodeURIComponent(team)}` : "";
  const queryParam = q ? `&q=${encodeURIComponent(q)}` : "";
  return apiJson<PageResponse<PostSummary>>(`/posts/page?categorySlug=${encodeURIComponent(slug)}&page=${page}&size=${size}${tagParam}${scopeParam}${teamParam}${queryParam}`);
}

// 공지사항 목록. tag 를 주면 공지 / 중요 / 이벤트 중 그 말머리만 (없으면 전체), scope 는 전체 공지 / 팀 공지 탭,
// team 은 팀 공지 탭에서 고른 팀 (없으면 모든 팀)
export function fetchNoticePage(page: number, tag?: PostTag, size?: number, scope?: NoticeScope, team?: string, q?: string): Promise<PageResponse<PostSummary>> {
  return fetchPostPage(NOTICE_CATEGORY_SLUG, page, size, tag, scope, team, q);
}

// 게시판은 일반게시판 / 익명게시판 탭으로 나뉘어 있어 말머리를 함께 넘긴다
export function fetchBoardPage(page: number, tag?: PostTag, size?: number, q?: string): Promise<PageResponse<PostSummary>> {
  return fetchPostPage(BOARD_CATEGORY_SLUG, page, size, tag, undefined, undefined, q);
}

// 내 글(임시저장 포함, 임시저장이 먼저). 로그인 필요.
export function fetchMyPostsPage(page: number, size = LIST_PAGE_SIZE): Promise<PageResponse<PostSummary>> {
  return apiJson<PageResponse<PostSummary>>(`/posts/my?page=${page}&size=${size}`);
}

// 공지사항 카테고리. 공지는 공지사항 목록에서만 쓰고 게시판과 섞이지 않는다.
export const NOTICE_CATEGORY_SLUG = "notice";
// 인트라넷 게시판 글이 들어가는 카테고리. 공지(notice)와 분리해 두 목록이 섞이지 않게 한다.
export const BOARD_CATEGORY_SLUG = "employee-board";

// 게시판 미리보기(인트라넷 메인). 말머리별로 앞에서 size 개: 고정글 먼저, 그 다음 최신순.
export async function fetchBoardPosts(size: number, tag?: PostTag): Promise<PostSummary[]> {
  return (await fetchPostPage(BOARD_CATEGORY_SLUG, 0, size, tag)).content;
}

// 인트라넷 메인의 공지 미리보기: 전체 공지 / 팀 공지를 따로 앞에서 size 개 (고정글 먼저, 그 다음 최신순)
// 팀 공지는 모든 팀 것을 볼 수 있지만, 홈의 "팀 공지" 칸은 본인 부서 것만 (myTeam=true)
export async function fetchNoticePreview(size: number, scope: NoticeScope): Promise<PostSummary[]> {
  if (scope === "team") {
    return (await apiJson<PageResponse<PostSummary>>(`/posts/page?categorySlug=${NOTICE_CATEGORY_SLUG}&page=0&size=${size}&scope=team&myTeam=true`)).content;
  }
  return (await fetchPostPage(NOTICE_CATEGORY_SLUG, 0, size, undefined, scope)).content;
}

// 공지 미리보기(공개 홈). 고정글 먼저, 그 다음 최신순으로 앞에서 size 개
export function fetchNotices(size?: number): Promise<PostSummary[]> {
  const sizeParam = size ? `&size=${size}` : "";
  return apiJson<PostSummary[]>(`/posts?categorySlug=${NOTICE_CATEGORY_SLUG}${sizeParam}`);
}

// 팀 공지 탭의 팀 목록 (직원에게는 모든 부서, 이름순)
export function fetchNoticeTeams(): Promise<string[]> {
  return apiJson<string[]>("/posts/notice-teams");
}
