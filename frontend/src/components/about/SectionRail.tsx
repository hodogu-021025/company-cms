import type { CSSProperties } from "react";

export interface RailItem {
  id: string;
  label: string;
}

const mono: CSSProperties = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" };

// 화면 오른쪽에 고정된 섹션 레일. 현재 섹션이 강조되고, 누르면 그 섹션으로 부드럽게 이동한다.
// 좁은 화면에서는 CSS(.about-rail)로 숨긴다.
export function SectionRail({ items, activeId }: { items: RailItem[]; activeId: string }) {
  return (
    <nav className="about-rail" aria-label="섹션 이동">
      {items.map((item, i) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
            aria-current={active ? "true" : undefined}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              background: "transparent",
              border: "none",
              padding: "9px 0",
              cursor: "pointer",
              color: active ? "var(--color-text)" : "var(--color-text-muted)",
              transition: "color 0.25s",
            }}
          >
            <span style={{ ...mono, fontSize: 14, fontWeight: active ? 700 : 500, letterSpacing: 1, minWidth: 26, textAlign: "right" }}>{String(i).padStart(2, "0")}</span>
            <span
              style={{
                width: active ? 40 : 16,
                height: active ? 2 : 1,
                backgroundColor: active ? "var(--color-text)" : "var(--color-border)",
                transition: "width 0.3s, background-color 0.3s",
              }}
            />
            <span style={{ ...mono, fontSize: 14, fontWeight: 700, letterSpacing: 2.5, opacity: active ? 1 : 0, transform: active ? "translateX(0)" : "translateX(-6px)", transition: "opacity 0.3s, transform 0.3s" }}>
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
