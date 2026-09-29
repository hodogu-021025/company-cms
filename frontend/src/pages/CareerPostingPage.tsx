import type { CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { Header } from "../components/Header";
import { careerGroupBySlug } from "../data/careerGroups";
import { isPostingClosed } from "../data/careerPostings";
import { useCareerPosting } from "../data/useCareerPostings";
import { LogoLoader } from "../components/LogoLoader";
import { CareerPostingHeader } from "../components/CareerPostingHeader";

// 전형 절차 (모든 공고 공통)
const HIRING_STEPS = ["서류 접수", "적성 검사", "서류 검토", "비대면 면접", "대면 면접", "최종 합격"];

// 공고 상세(/careers/:group/:id). 주요 업무·자격 요건·우대 사항·전형 안내를 보여주고, 지원하기는 지원 페이지(로그인 필요)로 잇는다
export function CareerPostingPage() {
  const { group: slug, id } = useParams();
  const group = careerGroupBySlug(slug);
  // 공고는 서버에서 읽는다. undefined 면 읽는 중, null 이면 없는 공고
  const { posting, error } = useCareerPosting(slug, id);

  return (
    <div>
      <Header />
      <div className="page-fade-up" style={{ maxWidth: 800, margin: "0 auto", padding: "40px 24px", minHeight: "calc(100vh - 73px)" }}>
        <Link to={group ? `/careers/${group.slug}` : "/careers"} style={{ fontSize: 13, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}>
          ‹ {group ? `${group.name} 공고` : "채용공고"}
        </Link>

        {error ? (
          <p style={{ margin: "16px 0 0", fontSize: 15, color: "var(--color-danger)" }}>공고를 불러오지 못했습니다.</p>
        ) : posting === undefined ? (
          <LogoLoader size={28} label="공고 불러오는 중" style={{ padding: "40px 0" }} />
        ) : posting === null ? (
          <p style={{ margin: "16px 0 0", fontSize: 15, color: "var(--color-text-muted)" }}>없는 공고입니다.</p>
        ) : (
          <>
            <div style={{ marginTop: 12 }}>
              <CareerPostingHeader posting={posting} />
            </div>

            <Section title="주요 업무" items={posting.responsibilities} />
            <Section title="자격 요건" items={posting.requirements} />
            <Section title="우대 사항" items={posting.preferred} />

            {/* 전형 절차는 모든 공고가 같다. 단계를 글로 나열한다 (좁은 화면에서는 줄바꿈) */}
            <section style={{ marginTop: 28 }}>
              <h2 style={{ margin: "0 0 10px", fontSize: 18, color: "var(--color-text)" }}>전형 안내</h2>
              {/* 단계마다 "step N" 을 이름 위에 작게 얹는다. 화살표는 이름 줄 높이에 맞춘다 */}
              <ol aria-label="전형 절차" style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: "10px 6px", fontSize: 15, color: "var(--color-text)" }}>
                {HIRING_STEPS.map((step, index) => (
                  <li key={step} style={{ display: "flex", alignItems: "flex-end", gap: 6, wordBreak: "keep-all" }}>
                    <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, lineHeight: 1, color: "var(--color-primary)" }}>step {index + 1}</span>
                      <span style={{ fontWeight: 600, lineHeight: 1.3 }}>{step}</span>
                    </span>
                    {index < HIRING_STEPS.length - 1 && <span aria-hidden="true" style={{ margin: "0 6px", lineHeight: 1.3, color: "var(--color-text-muted)" }}>→</span>}
                  </li>
                ))}
              </ol>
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
                  로그인 후 이력서를 내고 적성검사(30분)를 통과하면 최종 제출됩니다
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
