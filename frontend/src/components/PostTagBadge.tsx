import type { CSSProperties } from "react";
import type { PostTag } from "../api/types";
import { POST_TAGS, tagPrefix } from "../data/postTags";

// 제목 앞에 붙는 말머리. 공지 말머리는 "[중요]" 글자로(중요·이벤트는 색을 입혀서),
// 게시판 말머리는 속이 비고 테두리·글자에만 색이 있는 작은 카드로 그린다 (일반게시판 파란색, 익명게시판 빨간색).
export function PostTagBadge({ tag, size = 13 }: { tag: PostTag; size?: number }) {
  const info = POST_TAGS[tag];
  if (info.kind === "board") {
    const card: CSSProperties = {
      display: "inline-block",
      flexShrink: 0,
      padding: "2px 8px",
      borderRadius: 6,
      fontSize: Math.max(size - 2, 10),
      fontWeight: 700,
      lineHeight: 1.4,
      color: info.color ?? "var(--color-text-muted)",
      backgroundColor: "transparent",
      border: `1px solid ${info.color ?? "var(--color-text-muted)"}`,
      verticalAlign: "middle",
    };
    return (
      <span data-testid={`post-tag-${tag}`} style={card}>
        {info.label}
      </span>
    );
  }
  return (
    <span data-testid={`post-tag-${tag}`} style={{ flexShrink: 0, fontWeight: 700, color: info.color ?? "inherit" }}>
      {tagPrefix(tag)}
    </span>
  );
}

// 아직 열어 보지 않은 새 글 표시(게시 후 3일까지). 열어 보면 서버가 읽음으로 기록해 다음 목록부터 사라지고, 3일이 지나면 저절로 사라진다.
export function NewBadge() {
  return (
    <span
      className="new-badge"
      aria-label="새 글"
      title="아직 읽지 않은 새 글 (게시 후 3일까지 표시)"
      style={{
        display: "inline-block",
        flexShrink: 0,
        marginLeft: 6,
        padding: "0 5px",
        borderRadius: 4,
        fontSize: 10,
        fontWeight: 800,
        lineHeight: "16px",
        color: "#fff",
        backgroundColor: "var(--color-primary)",
        verticalAlign: "middle",
      }}
    >
      N
    </span>
  );
}

// 팀 공지의 부서 표시. 그 부서 직원과 관리자에게만 보이는 글이라는 뜻으로 제목 앞에 붙는다
export function TeamBadge({ team, size = 13 }: { team: string; size?: number }) {
  return (
    <span
      data-testid="post-team"
      title="팀 공지: 이 부서 직원과 관리자만 볼 수 있습니다"
      style={{
        display: "inline-block",
        flexShrink: 0,
        marginRight: 4,
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: Math.max(size - 2, 10),
        fontWeight: 700,
        lineHeight: 1.4,
        color: "var(--color-primary)",
        backgroundColor: "color-mix(in srgb, var(--color-primary) 10%, transparent)",
        border: "1px solid color-mix(in srgb, var(--color-primary) 40%, transparent)",
        verticalAlign: "middle",
        whiteSpace: "nowrap",
      }}
    >
      {team}
    </span>
  );
}

// 목록 제목 뒤의 댓글 수 "[3]". 댓글이 없으면 그리지 않는다
export function CommentCount({ count }: { count?: number }) {
  if (!count || count <= 0) return null;
  return (
    <span aria-label={`댓글 ${count}개`} style={{ flexShrink: 0, marginLeft: 6, fontSize: "0.9em", fontWeight: 700, color: "var(--color-primary)" }}>
      [{count}]
    </span>
  );
}
