import { useEffect, useRef, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { LineIcon, type LineIconName } from "../components/LineIcon";
import { Reveal as BaseReveal } from "../components/Reveal";
import { PLANS, YEARLY_DISCOUNT_PERCENT, formatPrice, shortPlanName } from "../data/plans";
import heroVideo from "../image/frontend_background.mp4";
// 영상이 오기 전(첫 0.5초 안팎)에 보일 정지 화면
import heroPoster from "../image/hero_poster.webp";
import ctaStarImage from "../image/features_title.webp";

// 대외 홈. 흰 바탕 히어로(왼쪽 큰 세리프 제목과 소개글, 오른쪽 흐린 영상 덩어리와 얇은 원, 오른쪽 아래 SCROLL)로 시작해
// 흰색·연하늘 바탕 + 영상 색(파랑·남보라·보라)의 옅은 빛 번짐 + 흰 카드와 옅은 그림자 + 그라데이션 글자로 잇는다.
// 스크롤 애니메이션: 위쪽 진행 막대, 히어로 시차, 미리보기 창이 눕혀진 채 들어와 펴짐, 칸마다 흐림→선명 등장, 수치 카운트업.
// 칸별 효과: data-inview 가 붙은 요소는 화면에 들어올 때 .is-in 이 붙어 CSS 애니메이션이 시작된다
// (미리보기 대화·막대, 추이선 그리기, 단계 선·점, 수치 띠 반짝임). 카드는 마우스를 따라 빛이 움직인다.
// 스크롤을 다시 올려 요소가 화면 아래로 빠져나가면 표시를 떼어 효과가 거꾸로 풀린다(수치는 0으로 되돌아간다).
// 스타일은 index.css 의 hx-* 클래스에 모아 두고(반응형·호버·애니메이션), 여기서는 구조와 내용만 둔다.
// 방문자에게 보이는 예시는 늘 긍정적인 내용으로 둔다 (이탈·감소 같은 부정적인 지표는 쓰지 않는다).

const KEYWORDS = ["실시간 데이터 분석", "자동 리포트", "자연어 질의응답", "API 연동", "팀 협업", "보안 & 권한 관리", "이상치 감지", "대시보드"];

const STATS: [string, string][] = [
  ["1,200+", "도입 기업"],
  ["98%", "고객 만족도"],
  ["35%", "평균 업무 시간 절감"],
];

// 기능 격자 (넓은 화면 3열). span 은 차지하는 칸 수: 2+1 / 1+1+1 / 3 으로 빈틈 없이 채운다.
// 문구는 상세기능 화면과 같은 내용이다. points 는 가로 전체 카드 오른쪽에 두는 짧은 항목
const FEATURES: { icon: LineIconName; title: string; description: string; span: 1 | 2 | 3; points?: string[] }[] = [
  {
    icon: "chart",
    title: "쌓이는 즉시 분석",
    description: "배치를 기다리지 않습니다. 데이터가 들어오는 순간 지표가 초 단위로 갱신되고, 이상 징후는 알림으로 먼저 알려 드립니다.",
    span: 2,
  },
  { icon: "report", title: "리포트는 AI가 작성", description: "일간·주간·월간 리포트를 원하는 형식으로 만들어 슬랙과 이메일로 보냅니다.", span: 1 },
  { icon: "chat", title: "SQL 대신 대화로", description: "말로 물어보면 근거 데이터와 함께 답하고, 이어지는 작업까지 돕습니다.", span: 1 },
  { icon: "link", title: "API 연동", description: "쓰던 DB·스프레드시트·SaaS를 연결해 워크플로우를 그대로 잇습니다.", span: 1 },
  { icon: "lock", title: "보안 & 권한 관리", description: "역할별로 접근 권한을 세밀하게 나눠 민감한 데이터도 안심하고 다룹니다.", span: 1 },
  {
    icon: "team",
    title: "팀과 함께",
    description: "분석 결과와 리포트를 팀원들과 실시간으로 공유하고 함께 검토합니다.",
    span: 3,
    points: ["자동 리포트를 슬랙·이메일로 공유", "근거 데이터와 함께 검토", "PRO 최대 5명, SUPER 인원 무제한"],
  },
];

const STEPS: { step: string; icon: LineIconName; title: string; description: string }[] = [
  { step: "01", icon: "link", title: "연결", description: "쓰고 있는 DB·스프레드시트·SaaS를 API 한 번으로 연결합니다." },
  { step: "02", icon: "chat", title: "질문", description: "대시보드를 보거나, 그냥 말로 물어보세요. AI가 데이터를 찾아 답합니다." },
  { step: "03", icon: "report", title: "실행", description: "리포트 발송, 알림, 팀 공유까지 답변에서 바로 이어집니다." },
];

// 제품 미리보기의 막대 (요금제별 매출 증가 예시. 실제 수치가 아니라 화면 예시다)
const PREVIEW_BARS: { label: string; value: number; highlight?: boolean }[] = [
  { label: "Free", value: 18 },
  { label: "Lite", value: 32 },
  { label: "PRO", value: 64, highlight: true },
  { label: "SUPER", value: 41 },
];

// 첫 칸 기능 카드 안의 작은 추이선 (꾸밈용 예시: 오른쪽으로 갈수록 오른다)
const SPARK_POINTS = [12, 18, 15, 24, 22, 31, 29, 38, 36, 47, 52, 60];

// 홈의 등장 효과는 모두 되감기(위로 스크롤하면 거꾸로 풀림)로 쓴다
function Reveal(props: ComponentProps<typeof BaseReveal>) {
  return <BaseReveal replay {...props} />;
}

// 되감기 기준선: 화면 아래 12% 선. 요소가 아직 보이는 동안 거꾸로 풀리는 모습이 보이게 한다
const INVIEW_ROOT_MARGIN = "0px 0px -12% 0px";

// 스크롤에 따라 움직이는 효과들. 스크롤마다 React state를 바꾸면 페이지 전체가 다시 그려지므로,
// 영향받는 요소의 style만 ref로 직접 써서 리렌더 없이 프레임마다 갱신한다.
// 움직임 줄이기 설정이면 진행 막대만 두고 나머지는 멈춘다.
function useHomeScrollEffects() {
  const progressRef = useRef<HTMLDivElement>(null);
  const blobRef = useRef<HTMLDivElement>(null);
  const ringsRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let frame = 0;
    const apply = () => {
      const y = window.scrollY;
      const viewport = window.innerHeight;
      const scrollable = document.documentElement.scrollHeight - viewport;
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${scrollable > 0 ? Math.min(1, y / scrollable) : 0})`;
      if (reduceMotion) return;

      if (blobRef.current) blobRef.current.style.transform = `translate3d(0, ${y * 0.18}px, 0) scale(${1 + Math.min(y / 1600, 0.25)})`;
      if (ringsRef.current) ringsRef.current.style.transform = `rotate(${y * 0.03}deg)`;
      if (copyRef.current) {
        copyRef.current.style.transform = `translate3d(0, ${Math.min(y * 0.3, 220)}px, 0)`;
        copyRef.current.style.opacity = String(Math.max(0, 1 - y / 620));
      }
      // 미리보기 창: 화면 아래에서 눕혀진 채 들어와, 위로 올라올수록 똑바로 선다
      if (previewRef.current) {
        const top = previewRef.current.getBoundingClientRect().top;
        const progress = Math.min(1, Math.max(0, (viewport - top) / (viewport * 0.75)));
        previewRef.current.style.transform = `perspective(1400px) rotateX(${(1 - progress) * 18}deg) scale(${0.9 + progress * 0.1})`;
      }
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(apply);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    apply();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return { progressRef, blobRef, ringsRef, copyRef, previewRef };
}

// data-inview 요소가 화면에 들어오면 .is-in 을 붙이고, 위로 스크롤해 화면 아래로 빠져나가면 뗀다 (관찰자 하나로 모두 본다).
// 관찰자가 없거나(테스트·구형 브라우저) 움직임 줄이기 설정이면 처음부터 붙여 최종 모습을 보여 준다.
// 카드(.hx-card) 위에서는 마우스 위치를 --mx/--my 로 넘겨 빛 번짐이 따라다니게 한다.
function useSectionEffects() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const targets = root.querySelectorAll<Element>("[data-inview]");
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let observer: IntersectionObserver | undefined;
    if (reduceMotion || typeof IntersectionObserver === "undefined") {
      targets.forEach((target) => target.classList.add("is-in"));
    } else {
      const io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) entry.target.classList.add("is-in");
            else if (entry.boundingClientRect.top > 0) entry.target.classList.remove("is-in");
          }
        },
        { threshold: 0, rootMargin: INVIEW_ROOT_MARGIN },
      );
      targets.forEach((target) => io.observe(target));
      observer = io;
    }

    const onPointerMove = (event: PointerEvent) => {
      const card = (event.target as Element | null)?.closest?.<HTMLElement>(".hx-card");
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
      card.style.setProperty("--my", `${event.clientY - rect.top}px`);
    };
    root.addEventListener("pointermove", onPointerMove);
    return () => {
      observer?.disconnect();
      root.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return rootRef;
}

// 수치가 화면에 들어오면 0부터 목표값까지 올라가고, 위로 스크롤해 화면 아래로 빠져나가면 0으로 내려간다
// ("1,200+" → 앞뒤 글자는 두고 숫자만). 처음에는 최종값을 그려 두어, 관찰자가 없는 환경(테스트·구형 브라우저)이나
// 움직임 줄이기 설정에서도 값이 그대로 보인다.
function CountUp({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = ref.current;
    const match = value.match(/^(\D*)([\d,]+)(.*)$/);
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (!element || !match || reduceMotion || typeof IntersectionObserver === "undefined") return;
    const [, prefix, digits, suffix] = match;
    const target = Number(digits.replace(/,/g, ""));
    let current = 0;
    let frame = 0;
    const render = (n: number) => {
      element.textContent = `${prefix}${Math.round(n).toLocaleString("ko-KR")}${suffix}`;
    };
    const animateTo = (to: number) => {
      cancelAnimationFrame(frame);
      const from = current;
      const duration = to > from ? 1400 : 700;
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        current = from + (to - from) * (1 - Math.pow(1 - t, 3));
        render(current);
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
    render(0);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) animateTo(target);
          else if (entry.boundingClientRect.top > 0) animateTo(0);
        }
      },
      { threshold: 0, rootMargin: INVIEW_ROOT_MARGIN },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      element.textContent = value;
    };
  }, [value]);

  return <span ref={ref}>{value}</span>;
}

export function HomePage() {
  const { user } = useAuth();
  const { progressRef, blobRef, ringsRef, copyRef, previewRef } = useHomeScrollEffects();
  const pageRef = useSectionEffects();
  const startTo = user ? "/features" : "/signup";
  const startLabel = user ? "기능 살펴보기" : "무료로 시작하기";

  return (
    <div ref={pageRef} className="hx-page">
      <Header />

      <div ref={progressRef} className="hx-progress" aria-hidden="true" />

      {/* 1. 히어로: 흰 바탕 왼쪽에 큰 세리프 제목, 오른쪽에 흐린 영상 덩어리와 얇은 원 두 개, 오른쪽 아래 SCROLL */}
      <section className="hx-hero">
        <div className="hx-hero-art" aria-hidden="true">
          <div ref={ringsRef} className="hx-hero-rings">
            <span />
            <span />
          </div>
          <div ref={blobRef} className="hx-hero-blob">
            <video src={heroVideo} poster={heroPoster} autoPlay loop muted playsInline className="hx-hero-video" />
          </div>
        </div>

        <div className="hx-hero-inner">
          <div ref={copyRef} className="hx-hero-copy">
            <h1 className="hx-hero-title">
              <span className="hx-line">
                <span>
                  Ask <em>STAR</em>
                </span>
              </span>
              <span className="hx-line">
                <span>
                  Get <em>Answers</em>
                </span>
              </span>
            </h1>
            <p className="hx-hero-sub">AI에게 물어보세요. 답은 바로 나옵니다.</p>
            <p className="hx-hero-lead">
              수집부터 분석, 리포트, 공유까지 AI가 대신합니다.
              <br />
              복잡한 쿼리와 반복 업무는 맡기고, 팀은 결정에만 집중하세요.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="hx-scroll"
          aria-label="아래로 스크롤"
          onClick={() => document.getElementById("hx-after-hero")?.scrollIntoView({ behavior: "smooth", block: "start" })}
        >
          <span className="hx-scroll-line" />
          <span className="hx-scroll-text">SCROLL</span>
        </button>
      </section>

      {/* 2. 제품 미리보기: 눕혀진 채 들어와 스크롤할수록 똑바로 선다 */}
      <section id="hx-after-hero" className="hx-container hx-preview-wrap">
        <div ref={previewRef} className="hx-preview-tilt">
          <ProductPreview />
        </div>
      </section>

      {/* 3. 흐르는 키워드 띠. 같은 목록 두 벌이 한 벌 너비만큼씩 흘러 이음매 없이 이어진다 */}
      <div className="hx-marquee">
        {[0, 1].map((copy) => (
          <div key={copy} className="hx-marquee-group" aria-hidden={copy === 1}>
            {KEYWORDS.map((keyword) => (
              <span key={keyword} className="hx-marquee-item">
                <span className="hx-marquee-star" />
                {keyword}
              </span>
            ))}
          </div>
        ))}
      </div>

      {/* 4. 기능 격자 */}
      <section className="hx-section hx-container">
        <div className="hx-glow hx-glow-blue" aria-hidden="true" />
        <Reveal>
          <SectionHead eyebrow="WHY STAR" title="데이터 업무의 병목을 AI가 걷어냅니다" lead="기다리는 시간, 만드는 시간, 물어보는 시간. STAR는 이 셋을 AI로 대체합니다." />
        </Reveal>
        <div className="hx-bento">
          {FEATURES.map((feature, i) => (
            <Reveal key={feature.title} delay={i * 90} className={feature.span > 1 ? `hx-bento-span${feature.span}` : undefined}>
              <Link to="/features" className={`hx-card hx-feature${feature.points ? " hx-feature-row" : ""}`}>
                <div className="hx-feature-main">
                  <span className="hx-icon">
                    <LineIcon name={feature.icon} size={22} />
                  </span>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                  {i === 0 && <Sparkline />}
                  <span className="hx-more">
                    자세히 보기 <LineIcon name="arrow" size={14} />
                  </span>
                </div>
                {feature.points && (
                  <ul className="hx-feature-points">
                    {feature.points.map((point) => (
                      <li key={point}>
                        <span className="hx-check" aria-hidden="true" />
                        {point}
                      </li>
                    ))}
                  </ul>
                )}
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 5. 이용 흐름: 빛나는 선으로 잇는 세 단계 */}
      <section className="hx-section hx-container">
        <Reveal>
          <SectionHead eyebrow="HOW IT WORKS" title="연결하고, 묻고, 실행하세요" />
        </Reveal>
        <ol className="hx-steps" data-inview="">
          {STEPS.map((item, i) => (
            <li key={item.step}>
              <Reveal delay={i * 140}>
                <div className="hx-step-node">
                  <LineIcon name={item.icon} size={22} />
                </div>
                <div className="hx-step-label">STEP {item.step}</div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      {/* 6. 수치 띠 */}
      <section className="hx-container">
        <Reveal>
          <div className="hx-stats" data-inview="">
            {STATS.map(([value, label]) => (
              <div key={label} className="hx-stat">
                <div className="hx-stat-value hx-gradient-text">
                  <CountUp value={value} />
                </div>
                <div className="hx-stat-label">{label}</div>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* 7. 요금제: 네 장의 유리 카드 (값은 요금제 페이지와 같은 data/plans.ts) */}
      <section className="hx-section hx-container">
        <div className="hx-glow hx-glow-violet" aria-hidden="true" />
        <Reveal>
          <SectionHead
            eyebrow="PRICING"
            title={
              <>
                규모에 맞게 고르고,
                <br />
                언제든 바꾸세요
              </>
            }
            lead={`Free 플랜은 기간 제한 없이 무료예요. 연간 결제 시 모든 유료 플랜이 ${YEARLY_DISCOUNT_PERCENT}% 할인됩니다.`}
          />
        </Reveal>
        <div className="hx-plans">
          {PLANS.map((plan, i) => (
            <Reveal key={plan.id} delay={i * 90}>
              <Link to="/pricing" className={`hx-card hx-plan${plan.highlighted ? " hx-plan-featured" : ""}`}>
                {plan.highlighted && <span className="hx-plan-badge">가장 인기</span>}
                <div className="hx-plan-name">{shortPlanName(plan)}</div>
                <div className="hx-plan-price">
                  {formatPrice(plan.price)}
                  {plan.price > 0 && <span> / 월</span>}
                </div>
                <p className="hx-plan-tagline">{plan.tagline}</p>
                <ul>
                  {plan.features.slice(0, 3).map((feature) => (
                    <li key={feature}>
                      <span className="hx-check" aria-hidden="true" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 8. 마지막 행동 유도: 유리 별(features_title)을 문구 뒤에 크게 깐다 */}
      <section className="hx-container hx-cta-wrap">
        <Reveal>
          <div className="hx-cta" style={{ "--hx-cta-image": `url("${ctaStarImage}")` } as CSSProperties}>
            <h2>
              오늘 쌓인 데이터,
              <br />
              <span className="hx-gradient-text">오늘 바로</span> 물어보세요
            </h2>
            <div className="hx-actions hx-actions-center">
              <Link to={startTo} className="hx-button hx-button-primary">
                {startLabel}
                <LineIcon name="arrow" size={16} />
              </Link>
              <Link to="/inquiries" className="hx-button hx-button-glass">
                도입 문의하기
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}

function SectionHead({ eyebrow, title, lead }: { eyebrow: string; title: ReactNode; lead?: string }) {
  return (
    <div className="hx-head">
      <div className="hx-eyebrow">{eyebrow}</div>
      <h2>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}

// 제품 미리보기: 말로 물으면 근거 데이터와 차트로 답하는 장면 (꾸밈용이라 읽어 주지 않는다)
function ProductPreview() {
  const max = Math.max(...PREVIEW_BARS.map((bar) => bar.value));
  return (
    <div className="hx-preview" aria-hidden="true" data-inview="">
      <div className="hx-preview-body">
        <div className="hx-preview-question">지난달 매출이 가장 많이 늘어난 요금제는?</div>
        <div className="hx-preview-answer">
          <div className="hx-preview-summary">
            <LineIcon name="chart" size={16} />
            <span>
              <b>PRO</b> 플랜이 가장 많이 늘었어요.
            </span>
          </div>
          <div className="hx-preview-chart">
            {PREVIEW_BARS.map((bar, i) => (
              <div key={bar.label} className="hx-preview-col">
                <div
                  className={`hx-preview-bar${bar.highlight ? " is-highlight" : ""}`}
                  style={{ height: `${(bar.value / max) * 100}%`, transitionDelay: `${300 + i * 120}ms` }}
                />
                <span>{bar.label}</span>
              </div>
            ))}
          </div>
          <div className="hx-preview-chips">
            {["근거 데이터 3건", "주간 리포트에 추가", "팀에 공유"].map((chip) => (
              <span key={chip}>{chip}</span>
            ))}
          </div>
        </div>
        <div className="hx-preview-side">
          <div className="hx-preview-kpi">
            <span>이번 주 신규 가입</span>
            <b>+18%</b>
          </div>
          <div className="hx-preview-kpi">
            <span>자동 리포트</span>
            <b>매일 07:00</b>
          </div>
          <div className="hx-preview-alert">
            <span className="hx-preview-alert-dot" />
            목표 달성 · 신규 가입 18% 증가
          </div>
        </div>
      </div>
    </div>
  );
}

// 첫 기능 카드의 작은 추이선 (꾸밈용)
function Sparkline() {
  const width = 280;
  const height = 64;
  const max = Math.max(...SPARK_POINTS);
  const step = width / (SPARK_POINTS.length - 1);
  const points = SPARK_POINTS.map((value, i) => `${(i * step).toFixed(1)},${(height - (value / max) * (height - 6)).toFixed(1)}`).join(" ");
  return (
    <svg className="hx-spark" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true" data-inview="">
      <defs>
        <linearGradient id="hx-spark-line" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#9333ea" />
        </linearGradient>
        <linearGradient id="hx-spark-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="rgba(99,102,241,0.2)" />
          <stop offset="100%" stopColor="rgba(99,102,241,0)" />
        </linearGradient>
      </defs>
      <polygon className="hx-spark-area" points={`0,${height} ${points} ${width},${height}`} fill="url(#hx-spark-fill)" />
      <polyline
        className="hx-spark-line"
        points={points}
        pathLength={1}
        fill="none"
        stroke="url(#hx-spark-line)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
