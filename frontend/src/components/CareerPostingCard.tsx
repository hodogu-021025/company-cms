import { Link } from "react-router-dom";
import { isPostingClosed, type CareerPosting } from "../data/careerPostings";
import { CareerBadge } from "./CareerBadge";
import { CareerPostingMeta } from "./CareerPostingMeta";

// 공고 카드: 제목과 한 줄 요약. 직군 목록이 쓴다.
// 누르면 공고 상세로 간다
export function CareerPostingCard({ posting }: { posting: CareerPosting }) {
  const closed = isPostingClosed(posting);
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
        <CareerPostingMeta posting={posting} closed={closed} />
      </span>
    </Link>
  );
}
