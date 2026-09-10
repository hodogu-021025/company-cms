import type { CSSProperties } from "react";
import type { TechStory } from "./backendFeatures";

const mono: CSSProperties = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" };

// ▷ 버튼으로 연 설명 창: 그 기술로 이 프로젝트에서 구현한 기능을 항목별로 보여준다.
// 열리는 순서(index.css .about-code-*):
//   1) 상단바가 왼쪽에서 오른쪽으로 나타난다
//   2) 상단바 아래로 본문이 펼쳐진다 — 위쪽은 고정이고 아래로만 늘어난다
//   3) 요약과 항목들이 위에서부터 차례로 나타난다
// closing 이 true 면 역순으로 닫힌 뒤 onClosed 를 부른다.
export function FeatureWindow({
  title,
  story,
  closing = false,
  onClose,
  onClosed,
}: {
  title: string;
  story: TechStory;
  closing?: boolean;
  onClose: () => void;
  onClosed?: () => void;
}) {
  return (
    <div role="region" aria-label={`${title} 설명`}>
      {/* 1) 상단바: 신호등 점 + 위치 + 닫기. 닫힐 때는 마지막에 사라지므로 여기서 animationend 로 종료를 알린다 */}
      <div
        className={`about-code-bar${closing ? " is-closing" : ""}`}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) onClosed?.();
        }}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "10px 14px",
          border: "1px solid var(--color-border)",
          borderRadius: "14px 14px 0 0",
          backgroundColor: "var(--color-button-bg)",
        }}
      >
        <span style={{ display: "flex", gap: 6 }}>
          {["#ef4444", "#f59e0b", "#22c55e"].map((c) => (
            <span key={c} style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: c }} />
          ))}
        </span>
        <span style={{ ...mono, fontSize: 12, color: "var(--color-text-muted)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          <span style={{ color: "#22c55e", marginRight: 8 }}>▶</span>
          {story.context}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="설명 창 닫기"
          style={{ border: "none", background: "transparent", color: "var(--color-text-muted)", fontSize: 16, lineHeight: 1, padding: 4, cursor: "pointer" }}
        >
          ✕
        </button>
      </div>

      {/* 2) 본문: 아래로 펼쳐진다 (닫힐 때는 먼저 위로 접힌다) */}
      <div className={`about-code-body${closing ? " is-closing" : ""}`}>
        <div
          style={{
            border: "1px solid var(--color-border)",
            borderTop: "none",
            borderRadius: "0 0 14px 14px",
            backgroundColor: "var(--color-surface)",
            boxShadow: "0 24px 48px rgba(0, 0, 0, 0.12)",
            overflow: "hidden",
            padding: "18px 20px 20px",
          }}
        >
          <div className="about-code-line" style={{ animationDelay: "480ms" }}>
            <div style={{ ...mono, fontSize: 15, fontWeight: 800, letterSpacing: 1.5, color: "var(--color-text)", marginBottom: 10 }}>{title.toUpperCase()} · 이 프로젝트에서 한 일</div>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, wordBreak: "keep-all" }}>{story.summary}</p>
          </div>

          <ol style={{ listStyle: "none", margin: "16px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 10, maxHeight: 420, overflowY: "auto", paddingRight: 4 }}>
            {story.features.map((feature, i) => (
              <li
                key={feature.title}
                className="about-code-line"
                style={{
                  display: "grid",
                  gridTemplateColumns: "28px 1fr",
                  gap: 12,
                  padding: "12px 14px",
                  borderRadius: 10,
                  border: "1px solid var(--color-border)",
                  animationDelay: `${600 + i * 80}ms`,
                }}
              >
                <span style={{ ...mono, fontSize: 12, fontWeight: 700, color: "var(--color-text-muted)", paddingTop: 2 }}>{String(i + 1).padStart(2, "0")}</span>
                <span>
                  <span style={{ display: "block", fontSize: 14, fontWeight: 700, marginBottom: 3 }}>{feature.title}</span>
                  <span style={{ display: "block", fontSize: 13, lineHeight: 1.65, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>{feature.desc}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
