import { careerGroupBySlug } from "../data/careerGroups";
import { employmentShort, experienceLevel, formatPeriod, type CareerPosting } from "../data/careerPostings";

// 공고 한 줄 요약: 직군 ┃ 팀 ┃ 신입/경력 ┃ 고용 형태 ┃ 접수 기간. 세로 막대로 나눈다.
// 직군 목록 카드와 채용지원 폼이 같은 양식을 쓴다. 마감된 공고는 기간을 빨갛게
export function CareerPostingMeta({ posting, closed = false, fontSize = 13 }: { posting: CareerPosting; closed?: boolean; fontSize?: number }) {
  const items = [careerGroupBySlug(posting.group)?.name ?? posting.group, posting.team, experienceLevel(posting), employmentShort(posting), formatPeriod(posting)];
  return (
    <span style={{ display: "flex", alignItems: "center", flexWrap: "wrap", fontSize, color: "var(--color-text-muted)" }}>
      {items.map((item, i) => (
        <span key={item} style={{ display: "inline-flex", alignItems: "center" }}>
          {i > 0 && <span aria-hidden="true" style={{ width: 1, height: 12, margin: "0 10px", backgroundColor: "var(--color-text-muted)", opacity: 0.6 }} />}
          <span style={{ color: closed && i === items.length - 1 ? "var(--color-danger)" : undefined }}>{item}</span>
        </span>
      ))}
    </span>
  );
}
