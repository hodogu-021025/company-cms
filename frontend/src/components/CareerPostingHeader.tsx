import { formatPeriod, isPostingClosed, type CareerPosting } from "../data/careerPostings";
import { CareerBadge } from "./CareerBadge";

// 공고 머리 부분: 제목과 마감 배지, 소속·경력(고용 형태 포함)·근무지·접수 기간 표.
// 공고 상세 상단과 지원 접수 완료 화면이 같이 쓴다. compact 면(접수 완료) 접수 기간을 뺀다
export function CareerPostingHeader({ posting, titleAs: Title = "h1", titleSize = 28, compact = false }: { posting: CareerPosting; titleAs?: "h1" | "h2" | "h3"; titleSize?: number; compact?: boolean }) {
  const rows: [string, string][] = [
    ["소속", posting.team],
    // 고용 형태(정규직·인턴)는 경력 앞에 "정규직 | 경력 3년 이상" 꼴로
    ["경력", `${posting.employmentType} | ${posting.experience}`],
    ["근무지", posting.location],
  ];
  if (!compact) rows.push(["접수 기간", formatPeriod(posting)]);
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", margin: "0 0 8px" }}>
        <Title style={{ margin: 0, fontSize: titleSize, color: "var(--color-text)" }}>{posting.title}</Title>
        {isPostingClosed(posting) && <CareerBadge tone="muted">마감</CareerBadge>}
      </div>
      <dl
        style={{
          display: "grid",
          gridTemplateColumns: "96px 1fr",
          rowGap: 8,
          columnGap: 16,
          margin: "16px 0 0",
          padding: "16px 20px",
          borderRadius: 12,
          border: "1px solid var(--color-border)",
          backgroundColor: "var(--color-surface)",
          fontSize: 14,
        }}
      >
        {rows.map(([label, value]) => (
          <div key={label} style={{ display: "contents" }}>
            <dt style={{ color: "var(--color-text-muted)" }}>{label}</dt>
            <dd style={{ margin: 0, color: "var(--color-text)" }}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
