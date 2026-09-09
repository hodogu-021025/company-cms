import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Header } from "../components/Header";
import { Reveal } from "../components/Reveal";

interface Feature {
  title: string;
  description: string;
  icon: string;
}

const FEATURES: Feature[] = [
  { title: "실시간 데이터 분석", description: "쌓인 데이터를 실시간으로 분석해 의사결정에 필요한 인사이트를 바로 제공합니다.", icon: "📊" },
  { title: "맞춤형 자동 리포트", description: "매일/매주 원하는 주기로 업무에 필요한 리포트를 AI가 자동으로 작성합니다.", icon: "📝" },
  { title: "자연어 질의응답", description: "복잡한 쿼리 없이 궁금한 걸 말로 물어보면 AI가 데이터를 찾아 답해드립니다.", icon: "💬" },
  { title: "API 연동", description: "기존에 쓰던 도구들과 API로 손쉽게 연결해서 워크플로우를 그대로 이어갈 수 있습니다.", icon: "🔗" },
  { title: "팀 협업", description: "분석 결과와 리포트를 팀원들과 실시간으로 공유하고 함께 검토할 수 있습니다.", icon: "🤝" },
  { title: "보안 & 권한 관리", description: "역할별로 접근 권한을 세밀하게 나눠서 민감한 데이터도 안심하고 다룰 수 있습니다.", icon: "🔒" },
];

interface Highlight {
  eyebrow: string;
  title: string;
  description: string;
  bullets: string[];
  visual: ReactNode;
}

const STATS = [
  { value: 1200, suffix: "+", label: "도입 기업" },
  { value: 98, suffix: "%", label: "고객 만족도" },
  { value: 35, suffix: "%", label: "평균 업무 시간 절감" },
  { value: 24, suffix: "/7", label: "무중단 모니터링" },
];

const sectionStyle: CSSProperties = { maxWidth: 1040, margin: "0 auto", padding: "0 24px" };

// 가로 흐름 섹션의 패널마다 다른 강조색
const PANEL_ACCENTS = ["#3b82f6", "#8b5cf6", "#06b6d4", "#f59e0b", "#10b981", "#ef4444"];

function FeaturePanel({ feature, index, compact = false }: { feature: Feature; index: number; compact?: boolean }) {
  const accent = PANEL_ACCENTS[index % PANEL_ACCENTS.length];
  return (
    <div
      style={{
        position: "relative",
        overflow: "hidden",
        boxSizing: "border-box",
        width: compact ? "100%" : "min(520px, 72vw)",
        minHeight: compact ? undefined : 380,
        padding: compact ? "28px 24px" : "40px 36px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        borderRadius: 24,
        color: "#fff",
        background: `linear-gradient(160deg, ${accent} 0%, ${accent}cc 45%, #0f172a 100%)`,
        boxShadow: "0 24px 48px rgba(0, 0, 0, 0.18)",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          top: compact ? 12 : 20,
          right: compact ? 20 : 28,
          fontSize: compact ? 56 : 120,
          fontWeight: 900,
          lineHeight: 1,
          letterSpacing: -4,
          color: "rgba(255,255,255,0.14)",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {String(index + 1).padStart(2, "0")}
      </span>
      <span style={{ fontSize: compact ? 28 : 40, marginBottom: compact ? 12 : 20 }}>{feature.icon}</span>
      <h3 style={{ margin: "0 0 10px", fontSize: compact ? 20 : 28, lineHeight: 1.2 }}>{feature.title}</h3>
      <p style={{ margin: 0, fontSize: compact ? 13 : 15, lineHeight: 1.65, opacity: 0.88, maxWidth: 420 }}>{feature.description}</p>
    </div>
  );
}

// 섹션 높이를 뷰포트의 몇 배로 잡아, 그 구간을 스크롤하는 동안 화면은 고정(sticky)되고 패널 트랙만 가로로 이동한다.
function HorizontalFeatures() {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [shift, setShift] = useState(0);

  useEffect(() => {
    let frame = 0;
    function update() {
      const section = sectionRef.current;
      const track = trackRef.current;
      if (!section || !track) return;
      const rect = section.getBoundingClientRect();
      const scrollable = rect.height - window.innerHeight;
      const p = scrollable > 0 ? Math.min(1, Math.max(0, -rect.top / scrollable)) : 0;
      setProgress(p);
      setShift(Math.max(0, track.scrollWidth - window.innerWidth) * p);
    }
    function onScroll() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  const activeIndex = Math.min(FEATURES.length - 1, Math.round(progress * (FEATURES.length - 1)));

  return (
    <section ref={sectionRef} className="responsive-hide-mobile" style={{ position: "relative", height: "320vh" }}>
      <div style={{ position: "sticky", top: 0, height: "100vh", overflow: "hidden", display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ ...sectionStyle, width: "100%", boxSizing: "border-box", marginBottom: 32, display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 2, color: "var(--color-primary)", marginBottom: 10 }}>CORE FEATURES</div>
            <h2 style={{ margin: 0, fontSize: "clamp(26px, 3vw, 36px)", lineHeight: 1.2 }}>스크롤을 내리면 기능이 하나씩 지나갑니다</h2>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {FEATURES.map((feature, i) => (
              <span
                key={feature.title}
                style={{
                  width: i === activeIndex ? 28 : 8,
                  height: 8,
                  borderRadius: 999,
                  backgroundColor: i === activeIndex ? "var(--color-primary)" : "var(--color-border)",
                  transition: "width 0.3s ease, background-color 0.3s ease",
                }}
              />
            ))}
            <span style={{ marginLeft: 8, fontSize: 13, fontVariantNumeric: "tabular-nums", color: "var(--color-text-muted)" }}>
              {String(activeIndex + 1).padStart(2, "0")} / {String(FEATURES.length).padStart(2, "0")}
            </span>
          </div>
        </div>

        <div
          ref={trackRef}
          style={{
            display: "flex",
            gap: 28,
            padding: "12px 8vw 24px",
            width: "max-content",
            transform: `translate3d(${-shift}px, 0, 0)`,
            willChange: "transform",
          }}
        >
          {FEATURES.map((feature, i) => {
            const distance = Math.abs(i - progress * (FEATURES.length - 1));
            const scale = 1 - Math.min(0.08, distance * 0.05);
            return (
              <div key={feature.title} style={{ transform: `scale(${scale})`, transition: "transform 0.2s ease-out" }}>
                <FeaturePanel feature={feature} index={i} />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const mockupFrame: CSSProperties = {
  padding: 20,
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 16,
  boxShadow: "0 24px 48px rgba(0, 0, 0, 0.08)",
};

// 스크롤 위치(0~1)를 상단 진행 바와 배경 오브 시차(parallax)에 쓴다.
function useScrollProgress() {
  const [progress, setProgress] = useState(0);
  const [scrollY, setScrollY] = useState(0);
  useEffect(() => {
    let frame = 0;
    function onScroll() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        setScrollY(window.scrollY);
        setProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0);
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return { progress, scrollY };
}

// 화면에 들어오는 순간부터 0에서 목표 숫자까지 올라간다.
function CountUp({ value, suffix }: { value: number; suffix: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let frame = 0;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / 1200);
        const eased = 1 - Math.pow(1 - t, 3);
        setDisplay(Math.round(value * eased));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, { threshold: 0.5 });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return (
    <span ref={ref}>
      {display.toLocaleString("ko-KR")}
      {suffix}
    </span>
  );
}

// ---- 핵심 기능 목업 (CSS만으로 그린 간단한 화면) ----

function ChartMockup() {
  const bars = [42, 68, 55, 88, 73, 96];
  return (
    <div style={mockupFrame}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16, fontSize: 12, color: "var(--color-text-muted)" }}>
        <span>주간 매출 추이</span>
        <span style={{ color: "var(--color-primary)", fontWeight: 700 }}>▲ 12.4%</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {bars.map((width, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 28, fontSize: 11, color: "var(--color-text-muted)" }}>{["월", "화", "수", "목", "금", "토"][i]}</span>
            <div style={{ flex: 1, height: 10, borderRadius: 999, backgroundColor: "var(--color-button-bg)", overflow: "hidden" }}>
              <div
                className="features-bar"
                style={{ width: `${width}%`, height: "100%", borderRadius: 999, backgroundColor: "var(--color-primary)", opacity: 0.55 + i * 0.09, transitionDelay: `${i * 90}ms` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReportMockup() {
  const lines = [100, 92, 76, 96, 60];
  return (
    <div style={mockupFrame}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <span style={{ fontSize: 18 }}>📝</span>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700 }}>9월 2주차 주간 리포트</div>
          <div style={{ fontSize: 11, color: "var(--color-text-muted)" }}>AI가 오늘 오전 7:00에 자동 생성</div>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {lines.map((width, i) => (
          <div key={i} style={{ height: 8, borderRadius: 999, backgroundColor: "var(--color-button-bg)", overflow: "hidden" }}>
            <div className="features-bar" style={{ width: `${width}%`, height: "100%", backgroundColor: "var(--color-border)", transitionDelay: `${150 + i * 90}ms` }} />
          </div>
        ))}
      </div>
      <div style={{ marginTop: 16, padding: "10px 12px", borderRadius: 10, backgroundColor: "var(--color-button-bg)", fontSize: 12 }}>
        💡 이번 주 핵심: 신규 가입이 전주 대비 <b>18%</b> 늘었습니다.
      </div>
    </div>
  );
}

function ChatMockup() {
  const bubble = (mine: boolean): CSSProperties => ({
    maxWidth: "82%",
    padding: "10px 14px",
    borderRadius: 14,
    fontSize: 13,
    lineHeight: 1.5,
    alignSelf: mine ? "flex-end" : "flex-start",
    color: mine ? "var(--color-primary-text)" : "var(--color-text)",
    backgroundColor: mine ? "var(--color-primary)" : "var(--color-button-bg)",
  });
  return (
    <div style={{ ...mockupFrame, display: "flex", flexDirection: "column", gap: 10 }}>
      <Reveal from="right" delay={200} style={bubble(true)}>지난달 이탈률이 가장 높았던 요금제는?</Reveal>
      <Reveal from="left" delay={500} style={bubble(false)}>
        Lite 플랜이 <b>7.8%</b>로 가장 높았어요. 주로 가입 2주차에 이탈이 집중돼 있고, 리포트 기능을 한 번도 안 쓴 사용자가 대부분입니다.
      </Reveal>
      <Reveal from="right" delay={800} style={bubble(true)}>그 사용자들한테 보낼 리포트 초안 만들어줘</Reveal>
    </div>
  );
}

const HIGHLIGHTS: Highlight[] = [
  {
    eyebrow: "REAL-TIME",
    title: "데이터가 쌓이는 순간 바로 분석",
    description: "배치 작업을 기다릴 필요가 없습니다. 이벤트가 들어오는 즉시 지표가 갱신되고, 이상 징후는 알림으로 먼저 알려드립니다.",
    bullets: ["초 단위 대시보드 갱신", "이상치 자동 감지 알림", "원하는 지표를 드래그로 조합"],
    visual: <ChartMockup />,
  },
  {
    eyebrow: "AUTOMATION",
    title: "리포트는 AI가 쓰고, 당신은 결정만",
    description: "매일 아침 받아보던 리포트 작성 업무를 통째로 맡기세요. 팀별·주기별로 필요한 형식을 한 번만 정하면 됩니다.",
    bullets: ["일간/주간/월간 자동 발송", "핵심 인사이트 자동 요약", "슬랙·이메일로 바로 전달"],
    visual: <ReportMockup />,
  },
  {
    eyebrow: "CONVERSATION",
    title: "SQL 대신 그냥 물어보세요",
    description: "복잡한 쿼리를 몰라도 됩니다. 궁금한 걸 말로 물어보면 AI가 데이터를 찾아 근거와 함께 답하고, 이어지는 작업까지 도와줍니다.",
    bullets: ["자연어 → 데이터 조회", "근거 데이터 함께 제시", "후속 작업 바로 실행"],
    visual: <ChatMockup />,
  },
];

export function FeaturesPage() {
  const { progress, scrollY } = useScrollProgress();

  return (
    // 루트에 overflow를 걸면 안 된다: 조상에 overflow가 있으면 아래 sticky 섹션(진행 바, 가로 쇼케이스)이
    // 뷰포트가 아니라 그 조상 기준으로 고정돼 스크롤해도 화면이 멈추지 않는다. 가로 넘침은 각 섹션이 스스로 자른다.
    <div>
      <Header />

      {/* 스크롤 진행 바: 헤더 바로 아래 고정 */}
      <div style={{ position: "sticky", top: 0, zIndex: 90, height: 3, backgroundColor: "transparent" }}>
        <div style={{ height: "100%", width: `${progress * 100}%`, backgroundColor: "var(--color-primary)", transition: "width 0.1s linear" }} />
      </div>

      {/* 1. 히어로: 배경 오브가 스크롤 속도와 다르게(시차) 움직인다 */}
      <section style={{ position: "relative", padding: "96px 24px 80px", textAlign: "center", overflow: "hidden" }}>
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            top: -120,
            left: "12%",
            width: 360,
            height: 360,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(59,130,246,0.35), rgba(59,130,246,0) 70%)",
            transform: `translateY(${scrollY * 0.25}px)`,
            animation: "features-float 9s ease-in-out infinite",
            pointerEvents: "none",
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            top: 40,
            right: "8%",
            width: 300,
            height: 300,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(139,92,246,0.3), rgba(139,92,246,0) 70%)",
            transform: `translateY(${scrollY * -0.15}px)`,
            animation: "features-float 11s ease-in-out infinite reverse",
            pointerEvents: "none",
          }}
        />

        <div style={{ position: "relative" }}>
          <Reveal>
            <span style={{ display: "inline-block", padding: "6px 14px", borderRadius: 999, fontSize: 12, fontWeight: 700, letterSpacing: 1, color: "var(--color-primary)", backgroundColor: "rgba(59,130,246,0.12)", marginBottom: 20 }}>
              FEATURES
            </span>
          </Reveal>
          <Reveal delay={100}>
            <h1 style={{ margin: "0 0 16px", fontSize: "clamp(32px, 5vw, 52px)", lineHeight: 1.15, letterSpacing: -0.5 }}>
              데이터 업무의 모든 단계를
              <br />
              AI가 대신합니다
            </h1>
          </Reveal>
          <Reveal delay={200}>
            <p style={{ margin: "0 auto", maxWidth: 560, fontSize: 16, lineHeight: 1.7, color: "var(--color-text-muted)" }}>
              수집부터 분석, 리포트, 공유까지. 스크롤을 내리면서 우리 AI가 실제로 어떤 일을 해내는지 살펴보세요.
            </p>
          </Reveal>
          <div aria-hidden="true" style={{ marginTop: 56, fontSize: 22, color: "var(--color-text-muted)", animation: "features-bounce 1.6s ease-in-out infinite" }}>
            ↓
          </div>
        </div>
      </section>

      {/* 2. 핵심 기능: 화면이 고정된 채 스크롤에 따라 패널이 가로로 흘러간다 */}
      <HorizontalFeatures />
      {/* 모바일(가로 흐름이 어색한 폭)에서는 세로로 하나씩 떠오르는 목록으로 대체 */}
      <section className="responsive-hide-desktop" style={{ ...sectionStyle, paddingTop: 24, paddingBottom: 80 }}>
        <Reveal>
          <h2 style={{ margin: "0 0 32px", fontSize: 26, textAlign: "center" }}>핵심 기능</h2>
        </Reveal>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {FEATURES.map((feature, i) => (
            <Reveal key={feature.title} delay={i * 80}>
              <FeaturePanel feature={feature} index={i} compact />
            </Reveal>
          ))}
        </div>
      </section>

      {/* 3. 핵심 기능 자세히: 글과 목업이 좌우에서 번갈아 들어온다 */}
      <section style={{ backgroundColor: "var(--color-button-bg)", padding: "96px 0" }}>
        <div style={{ ...sectionStyle, display: "flex", flexDirection: "column", gap: 112 }}>
          {HIGHLIGHTS.map((item, i) => {
            const flip = i % 2 === 1;
            return (
              <div
                key={item.title}
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
                  gap: 48,
                  alignItems: "center",
                  direction: flip ? "rtl" : "ltr",
                }}
              >
                <Reveal from={flip ? "right" : "left"} style={{ direction: "ltr" }}>
                  <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 2, color: "var(--color-primary)", marginBottom: 12 }}>{item.eyebrow}</div>
                  <h2 style={{ margin: "0 0 14px", fontSize: 28, lineHeight: 1.25 }}>{item.title}</h2>
                  <p style={{ margin: "0 0 20px", fontSize: 15, lineHeight: 1.7, color: "var(--color-text-muted)" }}>{item.description}</p>
                  <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8, fontSize: 14 }}>
                    {item.bullets.map((bullet, j) => (
                      <Reveal key={bullet} delay={200 + j * 120} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ width: 22, height: 22, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: "var(--color-primary-text)", backgroundColor: "var(--color-primary)" }}>✓</span>
                        {bullet}
                      </Reveal>
                    ))}
                  </ul>
                </Reveal>
                <Reveal from={flip ? "left" : "right"} delay={120} style={{ direction: "ltr" }}>
                  {item.visual}
                </Reveal>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. 지표: 화면에 들어오면 숫자가 올라간다 */}
      <section style={{ ...sectionStyle, padding: "96px 24px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 24, textAlign: "center" }}>
          {STATS.map((stat, i) => (
            <Reveal key={stat.label} delay={i * 100}>
              <div style={{ fontSize: "clamp(32px, 4vw, 44px)", fontWeight: 800, color: "var(--color-primary)", letterSpacing: -1 }}>
                <CountUp value={stat.value} suffix={stat.suffix} />
              </div>
              <div style={{ marginTop: 6, fontSize: 14, color: "var(--color-text-muted)" }}>{stat.label}</div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 5. CTA */}
      <section style={{ ...sectionStyle, paddingBottom: 112 }}>
        <Reveal>
          <div style={{ padding: "56px 32px", borderRadius: 24, textAlign: "center", color: "#fff", background: "linear-gradient(135deg, #1d4ed8, #7c3aed)" }}>
            <h2 style={{ margin: "0 0 12px", fontSize: 28 }}>지금 바로 시작해보세요</h2>
            <p style={{ margin: "0 0 28px", fontSize: 15, opacity: 0.9 }}>Free 플랜으로 모든 기능을 먼저 경험해볼 수 있습니다.</p>
            <Link
              to="/pricing"
              style={{ display: "inline-block", padding: "14px 32px", fontSize: 15, fontWeight: 700, color: "#1d4ed8", backgroundColor: "#fff", borderRadius: 999, textDecoration: "none" }}
            >
              요금제 보러가기
            </Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
