import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { ApiError } from "../api/client";
import { COMMENT_MAX_LENGTH, canEditComment, commentAuthor, createComment, deleteComment, fetchComments, updateComment, type PostComment } from "../api/comments";
import { formatDateTime } from "../lib/format";
import { inputStyle, smallButtonStyle } from "../styles/shared";
import { EmptyStateCard } from "./EmptyStateCard";
import { LinkifiedText } from "./LinkifiedText";
import { LogoLoader } from "./LogoLoader";

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

// 글 상세 아래의 댓글. 원 댓글 아래에 답글을 들여 쓰고(한 단계. 답글에 답해도 같은 원 댓글 아래에 "@이름"을 붙여 이어진다), 내 댓글은 고치고 지울 수 있다 (관리자는 모든 댓글을 지운다).
// 익명게시판 글이면 작성자가 "글쓴이"·"익명1"… 로 보인다
export function PostComments({ postId }: { postId: number }) {
  const [comments, setComments] = useState<PostComment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 답글을 쓰는 중: 입력 칸이 열릴 원 댓글(rootId)과 답하는 댓글(target. 답글일 수도 있다). 고치는 중인 댓글
  const [replyingTo, setReplyingTo] = useState<{ rootId: number; target: PostComment } | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  // 댓글이 없을 때는 입력 칸을 숨겨 두고, "첫 댓글을 남겨 보세요." 카드를 누르면 연다 (댓글이 있으면 늘 보인다)
  const [composing, setComposing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchComments(postId)
      .then((list) => !cancelled && setComments(list))
      .catch((err) => !cancelled && setError(errorMessage(err, "댓글을 불러오지 못했습니다.")));
    return () => {
      cancelled = true;
    };
  }, [postId]);

  function reload() {
    fetchComments(postId)
      .then(setComments)
      .catch((err) => setError(errorMessage(err, "댓글을 불러오지 못했습니다.")));
  }

  async function add(content: string, parentId: number | null) {
    setError(null);
    try {
      await createComment(postId, content, parentId);
      setReplyingTo(null);
      reload();
      return true;
    } catch (err) {
      setError(errorMessage(err, "댓글을 등록하지 못했습니다."));
      return false;
    }
  }

  async function save(comment: PostComment, content: string) {
    setError(null);
    try {
      const updated = await updateComment(postId, comment.id, content);
      setComments((current) => current?.map((c) => (c.id === updated.id ? updated : c)) ?? null);
      setEditingId(null);
      return true;
    } catch (err) {
      setError(errorMessage(err, "댓글을 고치지 못했습니다."));
      return false;
    }
  }

  async function remove(comment: PostComment) {
    if (!window.confirm("댓글을 삭제하시겠습니까?")) return;
    setError(null);
    try {
      await deleteComment(postId, comment.id);
      reload();
    } catch (err) {
      setError(errorMessage(err, "댓글을 삭제하지 못했습니다."));
    }
  }

  // 답글은 원 댓글별로 한 번만 묶는다 (댓글마다 전체를 다시 거르지 않게)
  const topLevel: PostComment[] = [];
  const repliesByParent = new Map<number, PostComment[]>();
  let count = 0;
  for (const c of comments ?? []) {
    if (!c.deleted) count++;
    if (c.parentId === null) topLevel.push(c);
    else repliesByParent.set(c.parentId, [...(repliesByParent.get(c.parentId) ?? []), c]);
  }
  const repliesOf = (id: number) => repliesByParent.get(id) ?? [];

  function renderComment(comment: PostComment, isReply: boolean) {
    return (
      <div key={comment.id} style={{ padding: "12px 0", borderTop: isReply ? "none" : "1px solid var(--color-border)" }}>
        {comment.deleted ? (
          <p style={{ margin: 0, fontSize: 14, color: "var(--color-text-muted)" }}>{comment.content}</p>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
              <strong style={{ fontSize: 13, color: comment.anonymousLabel === "글쓴이" ? "var(--color-primary)" : "var(--color-text)" }}>{commentAuthor(comment)}</strong>
              <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>
                {formatDateTime(comment.createdAt)}
                {comment.editedAt && " · 수정됨"}
              </span>
            </div>
            {editingId === comment.id ? (
              <CommentForm initial={comment.content} submitLabel="저장" onSubmit={(text) => save(comment, text)} onCancel={() => setEditingId(null)} autoFocus />
            ) : (
              <div style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: "pre-wrap", wordBreak: "break-word", color: "var(--color-text)" }}>
                <LinkifiedText text={comment.content} linkStyle={{ color: "var(--color-primary)" }} />
              </div>
            )}
            {editingId !== comment.id && (
              <div style={{ display: "flex", gap: 12, marginTop: 6 }}>
                <button
                  type="button"
                  onClick={() => setReplyingTo(replyingTo?.target.id === comment.id ? null : { rootId: comment.parentId ?? comment.id, target: comment })}
                  style={linkButtonStyle}
                >
                  답글
                </button>
                {canEditComment(comment) && (
                  <button type="button" onClick={() => setEditingId(comment.id)} style={linkButtonStyle}>
                    수정
                  </button>
                )}
                {comment.deletable && (
                  <button type="button" onClick={() => void remove(comment)} style={{ ...linkButtonStyle, color: "var(--color-danger)" }}>
                    삭제
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <section aria-label="댓글" style={{ borderTop: "1px solid var(--color-border)", marginTop: 32, paddingTop: 16 }}>
      <h2 style={{ fontSize: 15, margin: "0 0 12px" }}>
        댓글 {comments !== null && <span style={{ color: "var(--color-primary)" }}>{count}</span>}
      </h2>

      {error && <p role="alert" style={{ margin: "0 0 12px", fontSize: 13, color: "var(--color-danger)" }}>{error}</p>}
      {comments === null && !error && <LogoLoader size={20} style={{ padding: "8px 0" }} />}
      {comments !== null && topLevel.length === 0 && !composing && (
        <EmptyStateCard compact onClick={() => setComposing(true)}>
          첫 댓글을 남겨 보세요.
        </EmptyStateCard>
      )}

      {topLevel.length > 0 && (
        <div aria-label="댓글 목록" style={{ marginBottom: 16 }}>
          {topLevel.map((comment) => (
            <div key={comment.id}>
              {renderComment(comment, false)}
              {(repliesOf(comment.id).length > 0 || replyingTo?.rootId === comment.id) && (
                // 답글은 원 댓글 아래에 왼쪽 선을 두고 들여 쓴다
                <div aria-label="답글" style={{ marginLeft: 20, paddingLeft: 14, borderLeft: "2px solid var(--color-border)", marginBottom: 8 }}>
                  {repliesOf(comment.id).map((reply) => renderComment(reply, true))}
                  {replyingTo?.rootId === comment.id && (
                    <div style={{ padding: "8px 0" }}>
                      {/* 답하는 댓글이 바뀌면 새 칸으로 (답글에 답하면 "@이름 "을 미리 넣는다) */}
                      <CommentForm
                        key={replyingTo.target.id}
                        initial={replyingTo.target.parentId === null ? "" : `@${mentionName(replyingTo.target)} `}
                        placeholder="답글을 입력하세요"
                        submitLabel="답글 등록"
                        onSubmit={(text) => add(text, replyingTo.target.id)}
                        onCancel={() => setReplyingTo(null)}
                        autoFocus
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {(topLevel.length > 0 || composing) && (
        <div style={{ marginTop: 16 }}>
          <CommentForm placeholder="댓글을 입력하세요" submitLabel="등록" onSubmit={(text) => add(text, null)} autoFocus={composing && topLevel.length === 0} />
        </div>
      )}
    </section>
  );
}

// 댓글·답글 쓰기와 고치기에 같이 쓰는 입력 칸. 성공하면 비운다 (고치기는 닫힌다)
function CommentForm({
  initial = "",
  placeholder,
  submitLabel,
  onSubmit,
  onCancel,
  autoFocus = false,
}: {
  initial?: string;
  placeholder?: string;
  submitLabel: string;
  onSubmit: (content: string) => Promise<boolean>;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState(initial);
  // 미리 넣은 글("@이름 ")이 있으면 커서를 그 뒤에 둔다
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = textareaRef.current;
    if (autoFocus && el) el.setSelectionRange(el.value.length, el.value.length);
  }, [autoFocus]);
  const [busy, setBusy] = useState(false);
  const blank = text.trim() === "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (blank || busy) return;
    setBusy(true);
    const ok = await onSubmit(text.trim());
    setBusy(false);
    if (ok && !onCancel) setText("");
  }

  return (
    <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <textarea
        ref={textareaRef}
        aria-label={placeholder ?? submitLabel}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        maxLength={COMMENT_MAX_LENGTH}
        rows={3}
        autoFocus={autoFocus}
        style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit", lineHeight: 1.5 }}
      />
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={busy} style={smallButtonStyle}>
            취소
          </button>
        )}
        <button type="submit" disabled={blank || busy} style={{ ...smallButtonStyle, border: "none", backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", opacity: blank || busy ? 0.5 : 1 }}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

// 답글에 답할 때 앞에 붙이는 이름. 익명게시판이면 익명 표시만 (관리자에게도 실명이 새지 않게)
function mentionName(comment: PostComment): string {
  return comment.anonymousLabel ?? comment.authorName ?? "";
}

const linkButtonStyle: CSSProperties = { padding: 0, border: "none", background: "transparent", fontSize: 12, fontWeight: 600, color: "var(--color-text-muted)", cursor: "pointer", fontFamily: "inherit" };
