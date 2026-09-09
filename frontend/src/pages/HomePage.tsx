import { useEffect, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { fetchNotices } from "../api/notices";
import type { PostSummary } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { Reveal } from "../components/Reveal";
import heroVideo from "../image/frontend_background.mp4";

const container: CSSProperties = { maxWidth: 1080, margin: "0 auto", padding: "0 24px" };

const KEYWORDS = ["실시간 데이터 분석", "자동 리포트", "자연어 질의응답", "API 연동", "팀 협업", "보안 & 권한 관리", "이상치 감지", "대시보드"];

const PILLARS = [
  {
    icon: "📊",
    title: "쌓이는 즉시 분석",
    description: "배치를 기다리지 않습니다. 데이터가 들어오는 순간 지표가 갱신되고 이상 징후는 먼저 알려드립니다.",
    accent: "#2563eb",
  },
  {
    icon: "📝",
    title: "리포트는 AI가 작성",
    description: "일간·주간·월간 리포트를 원하는 형식으로 자동 생성해 슬랙과 이메일로 바로 전달합니다.",
    accent: "#7c3aed",
  },
  {
    icon: "💬",
    title: "SQL 대신 대화로",
    description: "궁금한 걸 말로 물어보면 근거 데이터와 함께 답하고, 이어지는 작업까지 도와줍니다.",
    accent: "#0891b2",
  },
];

const STEPS = [
  { step: "01", title: "연결", description: "쓰고 있는 DB·스프레드시트·SaaS를 API 한 번으로 연결합니다." },
  { step: "02", title: "질문", description: "대시보드를 보거나, 그냥 말로 물어보세요. AI가 데이터를 찾아 답합니다." },
  { step: "03", title: "실행", description: "리포트 발송, 알림, 팀 공유까지 답변에서 바로 이어집니다." },
];

const primaryButton: CSSProperties = {
  display: "inline-block",
  padding: "14px 28px",
  fontSize: 15,
  fontWeight: 700,
  color: "#fff",
  backgroundColor: "var(--color-primary)",
  borderRadius: 999,
  textDecoration: "none",
  boxShadow: "0 12px 32px rgba(37, 99, 235, 0.35)",
  transition: "transform 0.2s ease, box-shadow 0.2s ease",
};

const ghostButton: CSSProperties = {
  display: "inline-block",
  padding: "14px 28px",
  fontSize: 15,
  fontWeight: 700,
  color: "#fff",
  border: "1px solid rgba(255,255,255,0.5)",
  borderRadius: 999,
  textDecoration: "none",
  backdropFilter: "blur(6px)",
  transition: "background-color 0.2s ease",
};

function useScrollY() {
  const [scrollY, setScrollY] = useState(0);
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setScrollY(window.scrollY));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return scrollY;
}

export function HomePage() {
  const { user } = useAuth();
  const scrollY = useScrollY();
  const [notices, setNotices] = useState<PostSummary[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchNotices(3)
      .then((list) => !cancelled && setNotices(list))
      .catch(() => !cancelled && setNotices([]));
    return () => {
      cancelled = true;
    };
  }, []);

  // 히어로 글자는 스크롤보다 느리게 올라가며 서서히 사라진다(시차 효과)
  const heroShift = Math.min(scrollY * 0.35, 200);
  const heroFade = Math.max(0, 1 - scrollY / 520);

  return (
    <div>
      <Header />

      {/* 1. 히어로 */}
      <section style={{ position: "relative", minHeight: "calc(100vh - 75px)", display: "flex", alignItems: "center", overflow: "hidden", color: "#fff" }}>
        <video src={heroVideo} autoPlay loop muted playsInline style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: `translateY(${scrollY * 0.15}px) scale(1.08)` }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(15,23,42,0.72) 0%, rgba(15,23,42,0.55) 60%, var(--color-bg) 100%)" }} />

        <div style={{ ...container, position: "relative", width: "100%", padding: "80px 24px 120px", transform: `translateY(${heroShift}px)`, opacity: heroFade }}>
          <Reveal>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 14px", borderRadius: 999, fontSize: 12, fontWeight: 700, letterSpacing: 1, backgroundColor: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.2)", marginBottom: 24 }}>
              <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "#4ade80", boxShadow: "0 0 0 4px rgba(74,222,128,0.25)" }} />
              STAR AI · 지금 바로 사용 가능
            </span>
          </Reveal>
          <Reveal delay={100}>
            <h1 style={{ margin: "0 0 20px", maxWidth: 760, fontSize: "clamp(36px, 6vw, 64px)", lineHeight: 1.1, letterSpacing: -1, textShadow: "0 8px 32px rgba(0,0,0,0.35)" }}>
              데이터에게 물어보세요.
              <br />
              답은 <span style={{ color: "#93c5fd" }}>바로</span> 나옵니다.
            </h1>
          </Reveal>
          <Reveal delay={200}>
            <p style={{ margin: "0 0 36px", maxWidth: 560, fontSize: "clamp(15px, 1.6vw, 18px)", lineHeight: 1.7, color: "rgba(255,255,255,0.85)" }}>
              수집부터 분석, 리포트, 공유까지. 복잡한 쿼리와 반복 업무는 AI에게 맡기고, 팀은 결정에만 집중하세요.
            </p>
          </Reveal>
          <Reveal delay={300}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link to={user ? "/features" : "/signup"} className="home-primary-button" style={primaryButton}>
                {user ? "기능 살펴보기" : "무료로 시작하기"}
              </Link>
              <Link to="/pricing" className="home-ghost-button" style={ghostButton}>
                요금제 보기
              </Link>
            </div>
          </Reveal>
          <Reveal delay={450}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 28, marginTop: 56, fontSize: 13, color: "rgba(255,255,255,0.75)" }}>
              {[["1,200+", "도입 기업"], ["98%", "고객 만족도"], ["35%", "업무 시간 절감"]].map(([value, label]) => (
                <div key={label}>
                  <div style={{ fontSize: 24, fontWeight: 800, color: "#fff" }}>{value}</div>
                  <div>{label}</div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>

        <div aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, bottom: 24, textAlign: "center", fontSize: 22, color: "rgba(255,255,255,0.7)", animation: "features-bounce 1.6s ease-in-out infinite", opacity: heroFade }}>
          ↓
        </div>
      </section>

      {/* 2. 흐르는 키워드 띠 */}
      <div style={{ overflow: "hidden", borderTop: "1px solid var(--color-border)", borderBottom: "1px solid var(--color-border)", padding: "14px 0", backgroundColor: "var(--color-surface)" }}>
        <div className="home-marquee" style={{ display: "flex", gap: 40, width: "max-content" }}>
          {[...KEYWORDS, ...KEYWORDS].map((keyword, i) => (
            <span key={`${keyword}-${i}`} style={{ display: "inline-flex", alignItems: "center", gap: 10, fontSize: 14, fontWeight: 600, color: "var(--color-text-muted)", whiteSpace: "nowrap" }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: "var(--color-primary)" }} />
              {keyword}
            </span>
          ))}
        </div>
      </div>

      {/* 3. 핵심 가치 3가지 */}
      <section style={{ ...container, padding: "112px 24px 96px" }}>
        <Reveal>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 2, color: "var(--color-primary)", marginBottom: 10 }}>WHY STAR</div>
          <h2 style={{ margin: "0 0 12px", fontSize: "clamp(26px, 3.5vw, 40px)", lineHeight: 1.2 }}>데이터 업무의 세 가지 병목을 없앱니다</h2>
          <p style={{ margin: "0 0 44px", fontSize: 15, color: "var(--color-text-muted)", maxWidth: 560 }}>기다리는 시간, 만드는 시간, 물어보는 시간. STAR는 이 셋을 AI로 대체합니다.</p>
        </Reveal>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 20 }}>
          {PILLARS.map((pillar, i) => (
            <Reveal key={pillar.title} delay={i * 120}>
              <Link to="/features" className="home-card" style={{ display: "block", height: "100%", boxSizing: "border-box", padding: "32px 28px", borderRadius: 20, textDecoration: "none", color: "inherit", backgroundColor: "var(--color-surface)", border: "1px solid var(--color-border)", transition: "transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease" }}>
                <div style={{ width: 52, height: 52, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, borderRadius: 14, backgroundColor: `${pillar.accent}1a`, marginBottom: 20 }}>{pillar.icon}</div>
                <h3 style={{ margin: "0 0 10px", fontSize: 20 }}>{pillar.title}</h3>
                <p style={{ margin: "0 0 18px", fontSize: 14, lineHeight: 1.7, color: "var(--color-text-muted)" }}>{pillar.description}</p>
                <span style={{ fontSize: 13, fontWeight: 700, color: pillar.accent }}>자세히 보기 →</span>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 4. 이용 흐름 */}
      <section style={{ backgroundColor: "var(--color-button-bg)", padding: "96px 0" }}>
        <div style={container}>
          <Reveal>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 2, color: "var(--color-primary)", marginBottom: 10 }}>HOW IT WORKS</div>
            <h2 style={{ margin: "0 0 44px", fontSize: "clamp(26px, 3.5vw, 40px)", lineHeight: 1.2 }}>연결하고, 묻고, 실행하세요</h2>
          </Reveal>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 32, position: "relative" }}>
            {STEPS.map((item, i) => (
              <Reveal key={item.step} delay={i * 150} from="left">
                <div style={{ display: "flex", gap: 18 }}>
                  <div style={{ flexShrink: 0, width: 48, height: 48, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 800, color: "#fff", background: "linear-gradient(135deg, #2563eb, #7c3aed)", boxShadow: "0 8px 20px rgba(37,99,235,0.3)" }}>{item.step}</div>
                  <div>
                    <h3 style={{ margin: "10px 0 8px", fontSize: 20 }}>{item.title}</h3>
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, color: "var(--color-text-muted)" }}>{item.description}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 5. 최신 공지 + 요금제 티저 */}
      <section style={{ ...container, padding: "96px 24px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 40, alignItems: "start" }}>
        <Reveal>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 20 }}>
            <h2 style={{ margin: 0, fontSize: 24 }}>공지사항</h2>
            <Link to="/notices" style={{ fontSize: 13, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}>전체 보기 →</Link>
          </div>
          {notices === null && <p style={{ margin: 0, fontSize: 14, color: "var(--color-text-muted)" }}>불러오는 중...</p>}
          {notices !== null && notices.length === 0 && <p style={{ margin: 0, fontSize: 14, color: "var(--color-text-muted)" }}>등록된 공지가 없습니다.</p>}
          {notices !== null && notices.length > 0 && (
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column" }}>
              {notices.map((notice) => (
                <li key={notice.id} style={{ borderTop: "1px solid var(--color-border)" }}>
                  <Link to={`/board/${notice.id}`} className="home-notice" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, padding: "16px 4px", textDecoration: "none", color: "inherit" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      {notice.pinned && <span style={{ flexShrink: 0, padding: "2px 8px", borderRadius: 999, fontSize: 11, fontWeight: 700, color: "var(--color-primary)", backgroundColor: "rgba(37,99,235,0.12)" }}>고정</span>}
                      <span style={{ fontSize: 15, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{notice.title}</span>
                    </span>
                    <span style={{ flexShrink: 0, fontSize: 12, color: "var(--color-text-muted)" }}>
                      {notice.publishedAt ? new Date(notice.publishedAt).toLocaleDateString() : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Reveal>

        <Reveal delay={150}>
          <div style={{ position: "relative", overflow: "hidden", padding: "32px 28px", borderRadius: 24, color: "#fff", background: "linear-gradient(160deg, #1d4ed8, #7c3aed 70%, #0f172a)" }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 2, opacity: 0.8, marginBottom: 10 }}>PRO 플랜</div>
            <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 1 }}>
              29,900원<span style={{ fontSize: 14, fontWeight: 500, opacity: 0.8 }}> / 월</span>
            </div>
            <p style={{ margin: "12px 0 20px", fontSize: 14, opacity: 0.9, lineHeight: 1.6 }}>질의응답 무제한, 매일 자동 리포트, API 연동, 팀 협업까지. 연간 결제 시 15% 할인.</p>
            <Link to="/pricing" style={{ display: "inline-block", padding: "12px 22px", fontSize: 14, fontWeight: 700, color: "#1d4ed8", backgroundColor: "#fff", borderRadius: 999, textDecoration: "none" }}>
              플랜 비교하기
            </Link>
            <span aria-hidden="true" style={{ position: "absolute", right: -30, bottom: -40, width: 180, height: 180, borderRadius: "50%", background: "radial-gradient(circle, rgba(255,255,255,0.25), rgba(255,255,255,0) 70%)" }} />
          </div>
        </Reveal>
      </section>

      {/* 6. CTA */}
      <section style={{ ...container, paddingBottom: 96 }}>
        <Reveal>
          <div style={{ padding: "64px 32px", borderRadius: 28, textAlign: "center", backgroundColor: "var(--color-surface)", border: "1px solid var(--color-border)" }}>
            <h2 style={{ margin: "0 0 12px", fontSize: "clamp(26px, 3.5vw, 36px)" }}>오늘 바로 데이터에게 물어보세요</h2>
            <p style={{ margin: "0 0 28px", fontSize: 15, color: "var(--color-text-muted)" }}>Free 플랜으로 시작하고, 필요할 때 언제든 업그레이드할 수 있습니다.</p>
            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 12 }}>
              <Link to={user ? "/inquiries/new" : "/signup"} className="home-primary-button" style={primaryButton}>
                {user ? "도입 문의하기" : "무료로 시작하기"}
              </Link>
              <Link to="/inquiries" style={{ ...ghostButton, color: "var(--color-text)", border: "1px solid var(--color-border)" }}>
                문의하기
              </Link>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 7. 푸터 */}
      <footer style={{ borderTop: "1px solid var(--color-border)", padding: "32px 0", fontSize: 13, color: "var(--color-text-muted)" }}>
        <div style={{ ...container, display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12 }}>
          <span>© {new Date().getFullYear()} STAR. All rights reserved.</span>
          <div style={{ display: "flex", gap: 20 }}>
            <Link to="/about" style={{ color: "inherit", textDecoration: "none" }}>소개</Link>
            <Link to="/about/location" style={{ color: "inherit", textDecoration: "none" }}>오시는길</Link>
            <Link to="/inquiries" style={{ color: "inherit", textDecoration: "none" }}>문의</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
