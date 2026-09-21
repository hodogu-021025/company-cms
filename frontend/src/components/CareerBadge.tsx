// 채용공고의 고용 형태·마감 같은 짧은 표시. 직군 목록과 공고 상세가 같이 쓴다
export function CareerBadge({ children, tone = "primary" }: { children: string; tone?: "primary" | "muted" }) {
  const color = tone === "primary" ? "var(--color-primary)" : "var(--color-text-muted)";
  return (
    <span
      style={{
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        color,
        border: `1px solid ${color}`,
        backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)`,
      }}
    >
      {children}
    </span>
  );
}
