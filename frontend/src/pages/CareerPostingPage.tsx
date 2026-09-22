import type { CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { Header } from "../components/Header";
import { careerGroupBySlug } from "../data/careerGroups";
import { careerPostingById, formatPeriod, isPostingClosed } from "../data/careerPostings";
import { CareerBadge } from "../components/CareerBadge";
import careerStepImage from "../image/career_step.webp";

// 공고 상세(/careers/:group/:id). 주요 업무·자격 요건·우대 사항·전형 안내를 보여주고, 지원하기는 지원 페이지(로그인 필요)로 잇는다
export function CareerPostingPage() {
  const { group: slug, id } = useParams();
  const group = careerGroupBySlug(slug);
  const posting = careerPostingById(slug, id);

  return (
    <div>
      <Header />
      <div className="page-fade-up" style={{ maxWidth: 800, margin: "0 auto", padding: "40px 24px", minHeight: "calc(100vh - 73px)" }}>
        <Link to={group ? `/careers/${group.slug}` : "/careers"} style={{ fontSize: 13, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}>
          ‹ {group ? `${group.name} 공고` : "채용공고"}
        </Link>

        {posting === null ? (
          <p style={{ margin: "16px 0 0", fontSize: 15, color: "var(--color-text-muted)" }}>없는 공고입니다.</p>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", margin: "12px 0 8px" }}>
              <h1 style={{ margin: 0, fontSize: 28, color: "var(--color-text)" }}>{posting.title}</h1>
              <CareerBadge>{posting.employmentType}</CareerBadge>
              {isPostingClosed(posting) && <CareerBadge tone="muted">마감</CareerBadge>}
            </div>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>{posting.summary}</p>

            <dl
              style={{
                display: "grid",
                gridTemplateColumns: "96px 1fr",
                rowGap: 8,
                columnGap: 16,
                margin: "24px 0 0",
                padding: "16px 20px",
                borderRadius: 12,
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-surface)",
                fontSize: 14,
              }}
            >
              {(
                [
                  ["소속", posting.team],
                  ["경력", posting.experience],
                  ["근무지", posting.location],
                  ["접수 기간", formatPeriod(posting)],
                ] as [string, string][]
              ).map(([label, value]) => (
                <div key={label} style={{ display: "contents" }}>
                  <dt style={{ color: "var(--color-text-muted)" }}>{label}</dt>
                  <dd style={{ margin: 0, color: "var(--color-text)" }}>{value}</dd>
                </div>
              ))}
            </dl>

            <Section title="주요 업무" items={posting.responsibilities} />
            <Section title="자격 요건" items={posting.requirements} />
            <Section title="우대 사항" items={posting.preferred} />

            {/* 전형 절차는 모든 공고가 같아 그림 한 장으로 보여준다. 그림 속 글자는 alt 로도 읽힌다 */}
            <section style={{ marginTop: 28 }}>
              <h2 style={{ margin: "0 0 10px", fontSize: 18, color: "var(--color-text)" }}>전형 안내</h2>
              <img
                src={careerStepImage}
                alt="전형 절차: 1단계 서류 전형, 2단계 AI 적성검사, 3단계 비대면 면접, 4단계 대면 면접, 5단계 최종 합격"
                style={{ display: "block", width: "100%", height: "auto", borderRadius: 10 }}
              />
            </section>

            {/* 지원 안내 상자: 공고 이름을 다시 보여주고 큰 버튼으로 지원 페이지에 잇는다. 마감된 공고는 버튼 대신 안내 */}
            <aside
              aria-label="지원 안내"
              style={{
                marginTop: 36,
                padding: "22px 24px",
                borderRadius: 14,
                border: "1px solid color-mix(in srgb, var(--color-primary) 30%, transparent)",
                background: "linear-gradient(135deg, color-mix(in srgb, var(--color-primary) 10%, var(--color-surface)), var(--color-surface))",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 16,
                flexWrap: "wrap",
              }}
            >
              <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                <strong style={{ fontSize: 17, color: "var(--color-text)", wordBreak: "keep-all" }}>
                  {isPostingClosed(posting) ? "접수가 마감된 공고입니다" : `${posting.title} 포지션에 지원하기`}
                </strong>
                <span style={{ fontSize: 13, color: "var(--color-text-muted)" }}>
                  로그인 후 이력서 파일을 첨부해 접수할 수 있습니다
                </span>
              </span>
              {isPostingClosed(posting) ? (
                <Link to={`/careers/${posting.group}`} className="career-apply-button" style={{ ...applyButtonStyle, backgroundColor: "var(--color-button-bg)", color: "var(--color-text-muted)" }}>
                  다른 공고 보기
                  <span aria-hidden="true" className="career-apply-arrow">→</span>
                </Link>
              ) : (
                <Link to={`/careers/${posting.group}/${posting.id}/apply`} className="career-apply-button" style={applyButtonStyle}>
                  지원하기
                  <span aria-hidden="true" className="career-apply-arrow">→</span>
                </Link>
              )}
            </aside>
          </>
        )}
      </div>
    </div>
  );
}

const applyButtonStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  flexShrink: 0,
  padding: "13px 24px",
  borderRadius: 999,
  backgroundColor: "var(--color-primary)",
  color: "var(--color-primary-text)",
  fontSize: 15,
  fontWeight: 700,
  textDecoration: "none",
  whiteSpace: "nowrap",
};

function Section({ title, items }: { title: string; items: string[] }) {
  return (
    <section style={{ marginTop: 28 }}>
      <h2 style={{ margin: "0 0 10px", fontSize: 18, color: "var(--color-text)" }}>{title}</h2>
      <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6, fontSize: 15, lineHeight: 1.7, color: "var(--color-text)", wordBreak: "keep-all" }}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}
