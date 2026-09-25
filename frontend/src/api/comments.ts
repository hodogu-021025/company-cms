import { apiJson } from "./client";

// 공지·게시글 댓글 (/api/posts/{postId}/comments). 글을 볼 수 있는 사람만 보고 쓴다 (지금은 직원·관리자).
// 목록은 쓴 순서대로 평평하게 오고, 답글은 parentId 로 원 댓글 아래에 모은다 (답글은 한 단계만)
export interface PostComment {
  id: number;
  // 답글이면 원 댓글 id
  parentId: number | null;
  content: string;
  createdAt: string;
  // 고친 시각 (안 고쳤으면 null)
  editedAt: string | null;
  // 지운 댓글: 답글이 남아 있어 자리만 지킨다 (내용은 "삭제된 댓글입니다", 작성자 정보 없음)
  deleted: boolean;
  // 실명. 익명게시판 글에서는 본인·관리자에게만 온다
  authorId: number | null;
  authorName: string | null;
  // 익명게시판 글의 댓글 표시: "글쓴이" 또는 "익명1"·"익명2"… (그 밖의 글은 null)
  anonymousLabel: string | null;
  mine: boolean;
  editable: boolean;
  deletable: boolean;
}

// 댓글 최대 글자 수 (서버 PostComment.MAX_LENGTH 와 같다)
export const COMMENT_MAX_LENGTH = 1000;
// 댓글 고치기는 쓴 지 5분 안에만 (서버 PostComment.EDIT_WINDOW 와 같다). 목록을 받은 뒤 시간이 지나도 화면이 맞게 버튼을 감춘다
export const COMMENT_EDIT_WINDOW_MS = 5 * 60 * 1000;

export function canEditComment(comment: Pick<PostComment, "editable" | "createdAt">, now = Date.now()): boolean {
  return comment.editable && now - new Date(comment.createdAt).getTime() < COMMENT_EDIT_WINDOW_MS;
}

export function fetchComments(postId: number): Promise<PostComment[]> {
  return apiJson<PostComment[]>(`/posts/${postId}/comments`);
}

export function createComment(postId: number, content: string, parentId: number | null = null): Promise<PostComment> {
  return apiJson<PostComment>(`/posts/${postId}/comments`, { method: "POST", body: JSON.stringify({ content, parentId }) });
}

export function updateComment(postId: number, commentId: number, content: string): Promise<PostComment> {
  return apiJson<PostComment>(`/posts/${postId}/comments/${commentId}`, { method: "PATCH", body: JSON.stringify({ content }) });
}

export function deleteComment(postId: number, commentId: number): Promise<void> {
  return apiJson<void>(`/posts/${postId}/comments/${commentId}`, { method: "DELETE" });
}

// 댓글에 보이는 작성자: 일반 글은 실명, 익명 글은 "익명1" (본인·관리자에게는 "익명1 (홍길동)")
export function commentAuthor(comment: Pick<PostComment, "anonymousLabel" | "authorName">): string {
  if (comment.anonymousLabel === null) return comment.authorName ?? "";
  return comment.authorName ? `${comment.anonymousLabel} (${comment.authorName})` : comment.anonymousLabel;
}
