import type { CSSProperties } from "react";

// 불러오기 실패 문구와 "다시 시도" 버튼 (한 번 실패하면 새로고침 말고는 방법이 없던 화면에 쓴다)
export function ErrorRetry({ message, onRetry, style }: { message: string; onRetry: () => void; style?: CSSProperties }) {
  return (
    <div role="alert" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", margin: "0 0 12px", ...style }}>
      <span style={{ color: "var(--color-danger)", fontSize: 14 }}>{message}</span>
      <button
        type="button"
        onClick={onRetry}
        style={{ padding: "5px 12px", fontSize: 13, fontWeight: 600, borderRadius: 6, border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)", color: "var(--color-text)", cursor: "pointer" }}
      >
        다시 시도
      </button>
    </div>
  );
}
