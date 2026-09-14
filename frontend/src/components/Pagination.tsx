import type { CSSProperties } from "react";

// 번호 기반 페이지 이동. page 는 0부터 시작(백엔드 PageResponse 와 같음), 화면에는 1부터 보여준다.
// 문의·공지·게시글 등 목록 페이지에서 공통으로 쓴다. 페이지가 하나뿐이면 아무것도 그리지 않는다.
export function Pagination({
  page,
  totalPages,
  onChange,
  window = 5,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  // 한 번에 보여줄 번호 개수
  window?: number;
}) {
  if (totalPages <= 1) return null;

  const current = Math.min(Math.max(page, 0), totalPages - 1);
  // 현재 페이지가 가운데 오도록 번호 창을 잡되, 양 끝에서는 창을 안쪽으로 민다.
  const half = Math.floor(window / 2);
  const start = Math.max(0, Math.min(current - half, totalPages - window));
  const end = Math.min(totalPages - 1, start + window - 1);
  const numbers = Array.from({ length: end - start + 1 }, (_, i) => start + i);

  const go = (target: number) => {
    if (target !== current && target >= 0 && target < totalPages) onChange(target);
  };

  return (
    <nav aria-label="페이지 이동" style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 4, marginTop: 24 }}>
      <button type="button" className="pagination-button" style={buttonStyle} onClick={() => go(0)} disabled={current === 0} aria-label="첫 페이지">
        «
      </button>
      <button type="button" className="pagination-button" style={buttonStyle} onClick={() => go(current - 1)} disabled={current === 0} aria-label="이전 페이지">
        ‹
      </button>
      {start > 0 && <span style={ellipsisStyle}>…</span>}
      {numbers.map((n) => (
        <button
          key={n}
          type="button"
          className="pagination-button"
          onClick={() => go(n)}
          aria-current={n === current ? "page" : undefined}
          style={n === current ? activeStyle : buttonStyle}
        >
          {n + 1}
        </button>
      ))}
      {end < totalPages - 1 && <span style={ellipsisStyle}>…</span>}
      <button type="button" className="pagination-button" style={buttonStyle} onClick={() => go(current + 1)} disabled={current === totalPages - 1} aria-label="다음 페이지">
        ›
      </button>
      <button type="button" className="pagination-button" style={buttonStyle} onClick={() => go(totalPages - 1)} disabled={current === totalPages - 1} aria-label="마지막 페이지">
        »
      </button>
    </nav>
  );
}

const buttonStyle: CSSProperties = {
  minWidth: 34,
  height: 34,
  padding: "0 8px",
  border: "1px solid var(--color-border)",
  borderRadius: 8,
  backgroundColor: "var(--color-surface)",
  color: "var(--color-text)",
  fontSize: 13,
  cursor: "pointer",
};

// 활성/비활성이 같은 속성 키(border)를 쓰게 한다. borderColor 로 따로 덮어쓰면 비활성으로 돌아갈 때
// React 가 borderColor 만 지우고 border 는 값이 같다고 다시 쓰지 않아 테두리가 currentcolor(검정)로 남는다.
const activeStyle: CSSProperties = {
  ...buttonStyle,
  backgroundColor: "var(--color-primary)",
  border: "1px solid var(--color-primary)",
  color: "var(--color-primary-text)",
  fontWeight: 700,
  cursor: "default",
};

const ellipsisStyle: CSSProperties = {
  padding: "0 4px",
  color: "var(--color-text-muted)",
  fontSize: 13,
};
