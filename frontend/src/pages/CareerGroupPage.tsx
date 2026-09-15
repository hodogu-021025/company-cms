import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { Header } from "../components/Header";
import { careerGroupBySlug } from "../data/careerGroups";

// 직군별 공고 목록(/careers/develop 등). 아직 공고 데이터가 없어 안내 문구와 지원 링크만 둔다.
// 공고 목록이 생기면 이 직군으로 걸러 여기서 불러온다.
export function CareerGroupPage() {
  const { group: slug } = useParams();
  const group = careerGroupBySlug(slug);

  // 채용공고 페이지에서 아래쪽 버튼을 눌러 들어오므로, 그 스크롤 위치를 물려받지 않도록 맨 위에서 시작한다
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [slug]);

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

            <p style={{ margin: "28px 0 0", fontSize: 14, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
              현재 진행 중인 {group.name} 공고가 없습니다. 새로운 공고는 이 페이지에 올라옵니다.
            </p>
            <Link
              to="/careers/apply"
              style={{
                display: "inline-block",
                marginTop: 20,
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
