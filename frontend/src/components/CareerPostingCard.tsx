import { Link } from "react-router-dom";
import { careerGroupBySlug } from "../data/careerGroups";
import { isPostingClosed, type CareerPosting } from "../data/careerPostings";
import { CareerBadge } from "./CareerBadge";
import { CareerPostingMeta } from "./CareerPostingMeta";

// 공고 카드: 제목·요약·한 줄 요약과 오른쪽 STAR/직군 장식. 직군 목록과 지원 접수 완료 화면이 같이 쓴다.
// 누르면 공고 상세로 간다
export function CareerPostingCard({ posting }: { posting: CareerPosting }) {
  const closed = isPostingClosed(posting);
  const groupName = careerGroupBySlug(posting.group)?.name ?? posting.group;
  return (
    <Link
      to={`/careers/${posting.group}/${posting.id}`}
      className="career-posting-card"
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 16,
        padding: "20px 22px",
        borderRadius: 12,
        border: "1px solid var(--color-border)",
        backgroundColor: "var(--color-surface)",
        color: "var(--color-text)",
        textDecoration: "none",
        opacity: closed ? 0.6 : 1,
      }}
    >
      <span style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, minWidth: 0 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 18, fontWeight: 700 }}>{posting.title}</span>
          {closed && <CareerBadge tone="muted">마감</CareerBadge>}
        </span>
        <span style={{ fontSize: 14, lineHeight: 1.6, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>{posting.summary}</span>
        <CareerPostingMeta posting={posting} closed={closed} />
      </span>
      {/* 카드 오른쪽 장식: STAR 아래에 직군 이름을 크게. 좁은 화면에서는 index.css 가 숨긴다 */}
      <span className="career-posting-mark" aria-hidden="true" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", flexShrink: 0, lineHeight: 1, textAlign: "right" }}>
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.18em", color: "var(--color-text-muted)" }}>STAR</span>
        <span style={{ marginTop: 4, fontSize: 24, fontWeight: 800, letterSpacing: "0.04em", color: "var(--color-primary)", opacity: 0.85 }}>{groupName.toUpperCase()}</span>
      </span>
    </Link>
  );
}
