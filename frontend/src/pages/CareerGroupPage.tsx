import { Link, useParams } from "react-router-dom";
import { Header } from "../components/Header";
import { careerGroupBySlug } from "../data/careerGroups";
import { CareerBadge } from "../components/CareerBadge";
import { careerPostingsByGroup, formatDeadline, isPostingClosed } from "../data/careerPostings";

// 직군별 공고 목록(/careers/develop 등). 공고 카드를 누르면 상세(/careers/:group/:id)로 간다
export function CareerGroupPage() {
  const { group: slug } = useParams();
  const group = careerGroupBySlug(slug);
  const postings = group === null ? [] : careerPostingsByGroup(group.slug);

  return (
    <div>
      <Header />
      {/* 푸터와 같은 가로 폭(1080px + 좌우 24px 여백) */}
      <div className="page-fade-up" style={{ maxWidth: 1080, margin: "0 auto", padding: "40px 24px", minHeight: "calc(100vh - 73px)" }}>
        <Link to="/careers" style={{ fontSize: 13, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}>
          ‹ 채용공고
        </Link>

        {group === null ? (
          <p style={{ margin: "16px 0 0", fontSize: 15, color: "var(--color-text-muted)" }}>없는 직군입니다.</p>
        ) : (
          <>
            <h1 style={{ margin: "12px 0 8px", fontSize: 30, color: "var(--color-text)" }}>{group.name}</h1>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>{group.description}</p>

            {postings.length === 0 ? (
              <p style={{ margin: "28px 0 0", fontSize: 14, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
                현재 진행 중인 {group.name} 공고가 없습니다. 새로운 공고는 이 페이지에 올라옵니다.
              </p>
            ) : (
              <ul aria-label={`${group.name} 공고`} style={{ listStyle: "none", margin: "28px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
                {postings.map((posting) => {
                  const closed = isPostingClosed(posting);
                  return (
                    <li key={posting.id}>
                      <Link
                        to={`/careers/${group.slug}/${posting.id}`}
                        className="career-posting-card"
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 8,
                          padding: "20px 22px",
                          borderRadius: 12,
                          border: "1px solid var(--color-border)",
                          backgroundColor: "var(--color-surface)",
                          color: "var(--color-text)",
                          textDecoration: "none",
                          opacity: closed ? 0.6 : 1,
                        }}
                      >
                        <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span style={{ fontSize: 18, fontWeight: 700 }}>{posting.title}</span>
                          <CareerBadge>{posting.employmentType}</CareerBadge>
                          {closed && <CareerBadge tone="muted">마감</CareerBadge>}
                        </span>
                        <span style={{ fontSize: 14, lineHeight: 1.6, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>{posting.summary}</span>
                        <span style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 13, color: "var(--color-text-muted)" }}>
                          <span>{posting.team}</span>
                          <span>{posting.experience}</span>
                          <span>{posting.location}</span>
                          <span style={{ color: closed ? "var(--color-danger)" : "var(--color-text-muted)" }}>{formatDeadline(posting)}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}

            <Link
              to="/careers/apply"
              style={{
                display: "inline-block",
                marginTop: 28,
                padding: "10px 18px",
                borderRadius: 8,
                backgroundColor: "var(--color-primary)",
                color: "var(--color-primary-text)",
                fontSize: 14,
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              채용지원 안내
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
