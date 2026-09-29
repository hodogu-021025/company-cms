import { Link, useParams } from "react-router-dom";
import { Header } from "../components/Header";
import { careerGroupBySlug } from "../data/careerGroups";
import { CareerPostingCard } from "../components/CareerPostingCard";
import { LogoLoader } from "../components/LogoLoader";
import { useCareerPostings } from "../data/useCareerPostings";

// 직군별 공고 목록(/careers/develop 등). 공고 카드를 누르면 상세(/careers/:group/:id)로 간다
export function CareerGroupPage() {
  const { group: slug } = useParams();
  const group = careerGroupBySlug(slug);
  // 공고는 서버에서 읽는다 (없는 직군이면 읽지 않는다)
  const { postings, error } = useCareerPostings(group === null ? undefined : group.slug);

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

            {error ? (
              <p style={{ margin: "28px 0 0", fontSize: 14, color: "var(--color-danger)" }}>공고를 불러오지 못했습니다.</p>
            ) : postings === null ? (
              <LogoLoader size={28} label="공고 불러오는 중" style={{ padding: "28px 0" }} />
            ) : postings.length === 0 ? (
              <p style={{ margin: "28px 0 0", fontSize: 14, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
                현재 진행 중인 {group.name} 공고가 없습니다. 새로운 공고는 이 페이지에 올라옵니다.
              </p>
            ) : (
              <ul aria-label={`${group.name} 공고`} style={{ listStyle: "none", margin: "28px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
                {postings.map((posting) => (
                  <li key={posting.id}>
                    <CareerPostingCard posting={posting} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
