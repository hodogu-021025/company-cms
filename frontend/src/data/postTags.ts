import type { PostTag } from "../api/types";

// 글의 세부 카테고리(말머리) 표시 정보. 백엔드 PostTag 와 같은 값을 쓴다.
// 공지사항 글은 공지·중요·이벤트 중 하나, 게시판 글은 일반게시판·익명게시판 중 하나를 단다.
export type PostKind = "notice" | "board";

export interface PostTagInfo {
  label: string;
  kind: PostKind;
  // 말머리 글자색(공지) 또는 카드 배경색(게시판). null 이면 본문 글자색 그대로
  color: string | null;
}

export const POST_TAGS: Record<PostTag, PostTagInfo> = {
  NOTICE: { label: "공지", kind: "notice", color: "var(--color-text)" },
  IMPORTANT: { label: "중요", kind: "notice", color: "var(--color-danger)" },
  EVENT: { label: "이벤트", kind: "notice", color: "var(--color-primary)" },
  // 게시판 목록의 카드 색: 일반게시판 파란색, 익명게시판 빨간색
  GENERAL: { label: "일반게시판", kind: "board", color: "#2563eb" },
  ANONYMOUS: { label: "익명게시판", kind: "board", color: "#dc2626" },
};

// 글쓰기 화면에서 고를 수 있는 말머리 (순서대로 보여준다)
export function tagsFor(kind: PostKind): PostTag[] {
  return (Object.keys(POST_TAGS) as PostTag[]).filter((tag) => POST_TAGS[tag].kind === kind);
}

export function defaultTag(kind: PostKind): PostTag {
  return kind === "notice" ? "NOTICE" : "GENERAL";
}

// 제목 앞에 붙는 글자: "[공지]", "[중요]", "[익명게시판]" …
export function tagPrefix(tag: PostTag): string {
  return `[${POST_TAGS[tag].label}]`;
}

// 목록·상세에 보이는 작성자. 익명 글은 "익명"이고, 본인·관리자에게는 서버가 실명을 주므로 "익명 (홍길동)"으로 보여준다.
export function displayAuthor(tag: PostTag, authorName: string): string {
  if (tag !== "ANONYMOUS") return authorName;
  return authorName === "익명" ? "익명" : `익명 (${authorName})`;
}
