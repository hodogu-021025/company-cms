import { useState, type FormEvent } from "react";
import { ChatIcon } from "./intranet/ChatIcon";

// 게시판·공지사항 목록 위의 검색창. 검색어는 목록 주소(?q=)에 두므로, 값은 부모가 URL 에서 읽어 넘겨 준다.
// 비운 채 검색하면 검색을 푼다
export const SEARCH_MAX_LENGTH = 100;

export function ListSearchForm({ value, onSearch, label }: { value: string; onSearch: (query: string) => void; label: string }) {
  const [draft, setDraft] = useState(value);
  // 뒤로 가기·탭 전환처럼 주소가 바뀌면 입력칸도 맞춘다
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    onSearch(draft.trim());
  }

  return (
    <form role="search" aria-label={label} onSubmit={submit} style={{ display: "flex", gap: 6, alignItems: "center" }}>
      <span style={{ position: "relative", display: "flex", alignItems: "center" }}>
        <ChatIcon name="search" size={14} style={{ position: "absolute", left: 10, color: "var(--color-text-muted)", pointerEvents: "none" }} />
        <input
          type="search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={SEARCH_MAX_LENGTH}
          placeholder="제목·내용 검색"
          aria-label={`${label} 검색어`}
          style={{
            width: 220,
            maxWidth: "52vw",
            padding: "8px 10px 8px 30px",
            fontSize: 13,
            borderRadius: 8,
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-bg)",
            color: "var(--color-text)",
            fontFamily: "inherit",
          }}
        />
      </span>
      <button
        type="submit"
        style={{
          padding: "8px 14px",
          fontSize: 13,
          fontWeight: 600,
          borderRadius: 8,
          border: "1px solid var(--color-border)",
          backgroundColor: "var(--color-surface)",
          color: "var(--color-text)",
          cursor: "pointer",
          fontFamily: "inherit",
          whiteSpace: "nowrap",
        }}
      >
        검색
      </button>
    </form>
  );
}
