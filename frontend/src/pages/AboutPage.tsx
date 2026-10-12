import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Header } from "../components/Header";
import { Reveal } from "../components/Reveal";
import { BACKEND_FEATURES, type TechStory } from "../components/about/backendFeatures";
import { FeatureWindow } from "../components/about/FeatureWindow";
import { ErdDiagram } from "../components/about/ErdDiagram";
import { Marquee } from "../components/about/Marquee";
import { PipelineDiagram } from "../components/about/PipelineDiagram";
import { SectionRail, type RailItem } from "../components/about/SectionRail";
import { useInView, usePointerFine, useScrollReveal, useTypewriter } from "../components/about/hooks";
import backendLogo from "../image/backend_logo.webp";
import springBootLogo from "../image/spring_boot.webp";
import springDataJpaLogo from "../image/spring_data_jpa.webp";
import springSecurityLogo from "../image/spring_security.webp";
import jsonWebTokenLogo from "../image/json_web_token.webp";
import springCacheLogo from "../image/spring_cache.webp";
import gradleLogo from "../image/gradle.webp";
// 원본 파일이 SVG 라 확장자를 .svg 로 맞췄다 (.png 확장자면 브라우저가 PNG 로 해석하려다 깨진다).
import flywayLogo from "../image/flyway_logo.svg";
import reactIcon from "../image/react_logo.webp";
import tsIcon from "../image/ts_logo.webp";
import reactRouterIcon from "../image/react_router.webp";
import viteIcon from "../image/vite_logo.webp";
import vitestIcon from "../image/vitests_logo.webp";

// ---- 내용 (실제 구성 기준) ----------------------------------------------------------------

// 카드 설명은 개조식 핵심어만 — 자세한 내용은 ▷ 설명 창(backendFeatures.ts)에 있다.
const BACKEND_TECHS = [
  { name: "Spring Boot", role: "REST API · 배치 스케줄 · SSE · 프로필 분리", logo: springBootLogo },
  { name: "Spring Data JPA", role: "40개 테이블 매핑 · fetch join · 잠금", logo: springDataJpaLogo },
  { name: "Spring Security", role: "4단계 역할 접근 제어 · 로그인 시도 제한", logo: springSecurityLogo },
  // JWT 로고는 흰 글자라 흰 카드에서 안 보인다 → 어두운 칩 위에 올린다.
  { name: "JSON Web Token", role: "액세스 토큰 · 리프레시 회전 · 재사용 탐지", logo: jsonWebTokenLogo, logoOnDark: true },
  { name: "Spring Cache", role: "Caffeine · 사용자 상태 캐시", logo: springCacheLogo },
  { name: "Flyway", role: "스키마 버전 관리 · V1~V60", logo: flywayLogo },
  { name: "Gradle", role: "빌드 · 테스트 · Java 21 툴체인", logo: gradleLogo },
] as const;

const FRONTEND_TECHS = [
  { name: "React 19", role: "컴포넌트 UI · Suspense 지연 로딩", logo: reactIcon },
  { name: "TypeScript", role: "API 타입 명시 · 컴파일 단계 검증", logo: tsIcon },
  { name: "React Router 7", role: "라우팅 · 로그인/권한 가드", logo: reactRouterIcon },
  { name: "Vite 8", role: "HMR · 번들링 · /api 프록시", logo: viteIcon },
  { name: "Vitest", role: "화면·단위 테스트 580여 개 · CI 자동 실행", logo: vitestIcon },
];

// 60개 마이그레이션 가운데 기능이 크게 늘어난 지점만 골랐다 (전체는 cms/src/main/resources/db/migration)
const MIGRATIONS = [
  { version: "V1", title: "baseline_schema", desc: "회원·게시판·문의·접근 로그 기본 스키마" },
  { version: "V9", title: "messenger", desc: "사내 채팅방·메시지·읽음" },
  { version: "V21", title: "attendance_records", desc: "출퇴근 기록 (V22 휴가, V26 초과근무로 이어짐)" },
  { version: "V28", title: "email_verifications", desc: "가입·이메일 변경·비밀번호 재설정 인증 코드" },
  { version: "V37", title: "aptitude_test", desc: "채용 온라인 적성검사 문항·응시" },
  { version: "V56", title: "payments", desc: "모의 결제·환불·자동 갱신" },
  { version: "V60", title: "career_mail_status_…", desc: "결과 메일 상태·지원 철회·낙관적 잠금" },
];

const RAIL: RailItem[] = [
  { id: "about-intro", label: "INTRO" },
  { id: "about-backend", label: "BACKEND" },
  { id: "about-frontend", label: "FRONTEND" },
  { id: "about-database", label: "DATABASE" },
  { id: "about-cicd", label: "CI / CD" },
];

// ---- 공통 스타일 ---------------------------------------------------------------------------

const mono: CSSProperties = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" };
// 푸터와 같은 가로 폭(1080px + 좌우 24px 여백)
const container: CSSProperties = { maxWidth: 1080, margin: "0 auto", padding: "0 24px" };

function Eyebrow({ index, children }: { index: string; children: ReactNode }) {
  return (
    <div style={{ ...mono, display: "flex", alignItems: "center", gap: 12, fontSize: 12, letterSpacing: 3, color: "var(--color-text-muted)", marginBottom: 18 }}>
      <span>{index}</span>
      <span style={{ width: 40, height: 1, backgroundColor: "var(--color-text)" }} />
      <span>{children}</span>
    </div>
  );
}

function SectionTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <>
      <h2 style={{ margin: 0, fontSize: "clamp(34px, 5vw, 60px)", lineHeight: 1.05, letterSpacing: -1.5, fontWeight: 800 }}>{children}</h2>
      {sub && <p style={{ margin: "16px 0 0", maxWidth: 560, fontSize: 16, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>{sub}</p>}
    </>
  );
}

function Section({ id, children, alt = false }: { id: string; children: ReactNode; alt?: boolean }) {
  return (
    <section
      id={id}
      style={{
        padding: "120px 0",
        borderTop: "1px solid var(--color-border)",
        backgroundColor: alt ? "var(--color-button-bg)" : "transparent",
      }}
    >
      <div style={container}>{children}</div>
    </section>
  );
}

// 커서를 따라오는 아주 옅은 글로우. 흑백 톤을 해치지 않게 글자색을 6% 만 섞는다.
function CursorGlow() {
  const pointerFine = usePointerFine();
  // 위치는 state 가 아니라 CSS 변수로 바로 쓴다 (마우스를 움직일 때마다 다시 그리지 않는다). 부드러운 이동은 index.css 의 @property 전환
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pointerFine) return;
    let frame = 0;
    function onMove(e: MouseEvent) {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        ref.current?.style.setProperty("--glow-x", `${e.clientX}px`);
        ref.current?.style.setProperty("--glow-y", `${e.clientY}px`);
      });
    }
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(frame);
    };
  }, [pointerFine]);
  if (!pointerFine) return null;
  return (
    <div
      ref={ref}
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 0,
        pointerEvents: "none",
        background: "radial-gradient(360px circle at var(--glow-x, -1000px) var(--glow-y, -1000px), color-mix(in srgb, var(--color-text) 6%, transparent), transparent 70%)",
        transition: "--glow-x 0.08s linear, --glow-y 0.08s linear",
      }}
    />
  );
}

// 로고 이미지: 기본은 흑백, 호버(카드 호버 포함)하면 원래 색. 로고가 없는 항목은 첫 글자 타일.
// 높이만 size 로 고정하고 폭은 원본 비율을 따르게 해서, 가로로 긴 로고(Spring Data JPA 처럼 아이콘+글자)는
// 정사각형에 갇혀 작아지지 않고 옆으로 넓게 보인다. 폭 상한(size×2.5)을 넘으면 그 안에 contain 으로 맞춘다.
// onDark: 흰색 계열 로고(JWT)는 항상 어두운 칩 위에 그리고, 다크모드에서도 반전하지 않는다(.about-logo--keep).
function TechLogo({ src, name, size = 56, onDark = false }: { src?: string; name: string; size?: number; onDark?: boolean }) {
  if (src) {
    const chipPad = onDark ? Math.round(size * 0.18) : 0;
    const img = (
      <img
        src={src}
        alt=""
        className={`about-logo${onDark ? " about-logo--keep" : ""}`}
        loading="lazy"
        style={{
          height: size - chipPad * 2,
          width: "auto",
          maxWidth: Math.round(size * 2.5) - chipPad * 2,
          objectFit: "contain",
          objectPosition: "left center",
          display: "block",
        }}
        draggable={false}
      />
    );
    if (!onDark) return img;
    return (
      <span style={{ display: "inline-flex", alignItems: "center", height: size, padding: `0 ${chipPad + 6}px`, borderRadius: 12, backgroundColor: "#0f172a" }}>
        {img}
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      style={{
        ...mono,
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 12,
        border: "1px solid var(--color-text)",
        fontSize: size * 0.42,
        fontWeight: 800,
      }}
    >
      {name.slice(0, 1)}
    </span>
  );
}

// ---- 섹션들 --------------------------------------------------------------------------------

function IntroSection() {
  const [ref, inView] = useInView<HTMLDivElement>(0.2);
  // 자동 테스트 = 백엔드(JUnit) 360여 개 + 프론트엔드(Vitest) 580여 개
  const stats = [
    { value: "18", label: "도메인" },
    { value: "60", label: "DB 마이그레이션" },
    { value: "940+", label: "자동 테스트" },
    { value: "2", label: "CPU 아키텍처" },
  ];
  return (
    <section id="about-intro" style={{ minHeight: "88vh", display: "flex", alignItems: "center", padding: "80px 0 60px" }}>
      <div ref={ref} style={{ ...container, width: "100%" }}>
        <Eyebrow index="00">TECH STACK</Eyebrow>
        <h1 style={{ margin: 0, fontSize: "clamp(40px, 7vw, 92px)", lineHeight: 0.98, letterSpacing: -3, fontWeight: 800, wordBreak: "keep-all" }}>
          {["이 사이트는", "이렇게", "만들어졌습니다."].map((line, i) => (
            <span
              key={line}
              style={{
                display: "block",
                opacity: inView ? 1 : 0,
                transform: inView ? "translateY(0)" : "translateY(24px)",
                transition: `opacity 0.7s ${i * 120}ms, transform 0.7s ${i * 120}ms`,
              }}
            >
              {line}
            </span>
          ))}
        </h1>
        <p style={{ margin: "28px 0 0", maxWidth: 560, fontSize: 17, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all", opacity: inView ? 1 : 0, transition: "opacity 0.8s 400ms" }}>
          Spring Boot 백엔드와 React 프론트엔드를 Docker 이미지로 묶어 GitHub Actions 가 검증·배포하는 구조입니다.
          아래로 내리며 각 레이어를 직접 컨트롤 해보세요.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 40, marginTop: 56 }}>
          {stats.map((s, i) => (
            <div key={s.label} style={{ opacity: inView ? 1 : 0, transform: inView ? "translateY(0)" : "translateY(12px)", transition: `opacity 0.6s ${500 + i * 90}ms, transform 0.6s ${500 + i * 90}ms` }}>
              <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: -1, lineHeight: 1 }}>{s.value}</div>
              <div style={{ ...mono, fontSize: 11, letterSpacing: 2, color: "var(--color-text-muted)", marginTop: 8 }}>{s.label.toUpperCase()}</div>
            </div>
          ))}
        </div>
        <div aria-hidden="true" style={{ ...mono, marginTop: 72, fontSize: 11, letterSpacing: 3, color: "var(--color-text-muted)", display: "flex", alignItems: "center", gap: 12 }}>
          SCROLL
          <span style={{ display: "inline-block", width: 1, height: 40, backgroundColor: "var(--color-text)", transformOrigin: "top", animation: "about-scroll-line 1.8s ease-in-out infinite" }} />
        </div>
      </div>
    </section>
  );
}

interface ShowcaseTech {
  name: string;
  role: string;
  logo?: string;
  logoOnDark?: boolean;
}

// BACKEND·FRONTEND 공용 쇼케이스: 왼쪽에 기술 이름 목록, 오른쪽에는 로고 카드가 한 줄로 흐른다.
// 목록이 나타나는 방식(reveal):
//   - "type": 화면에 들어오면 한 줄씩 타이핑된다 (BACKEND)
//   - "scroll": 스크롤 진행도에 따라 문장 전체가 왼쪽에서 오른쪽으로 닦여 나온다 (FRONTEND)
// 줄이 다 나타나면 그 카드가 나타나고, 목록 항목에 커서를 올리면 카드 줄이 그 카드를 가운데로 데려와 색을 켠다.
// header 는 전체 진행도(0~1)를 받아 위쪽 제목 영역을 그린다(BACKEND 워드마크 스윕 등).
function TechShowcase({
  techs,
  header,
  reveal = "type",
  playButtons = false,
  code,
}: {
  techs: readonly ShowcaseTech[];
  header?: (progress: number) => ReactNode;
  reveal?: "type" | "scroll";
  // 줄 오른쪽에 ▷(실행) 버튼: 호버 시 나타나고, 누르면 초록으로 채워지며 오른쪽에 설명 창이 열린다
  playButtons?: boolean;
  // 기술 이름 → 설명 창 내용. 없으면 ▷ 는 카드 고정만 한다
  code?: Record<string, TechStory>;
}) {
  const [inViewRef, inView] = useInView<HTMLDivElement>(0.3);
  const [scrollRef, scrollProgress] = useScrollReveal<HTMLOListElement>(0.9, 0.4);
  const lines = techs.map((t) => t.name);
  const typewriter = useTypewriter(lines, reveal === "type" && inView, 28, 150);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  // ▷ 버튼으로 실행(고정)한 줄. 코드 창이 있으면 그 기술의 코드를 보여주고, 없으면 카드를 가운데에 고정한다.
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);
  // 코드 창이 닫히는 중: 역순 애니메이션이 끝날 때까지 창을 남겨 둔다
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  // 창이 열린 상태에서 다른 줄의 ▷ 를 누르면: 지금 창을 먼저 닫고, 닫힘이 끝난 뒤 이 줄을 연다
  const pendingIndexRef = useRef<number | null>(null);
  const focusIndex = hoverIndex ?? pinnedIndex;

  function finishClose() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setClosing(false);
    const next = pendingIndexRef.current;
    pendingIndexRef.current = null;
    setPinnedIndex(next);
  }

  function closeCode() {
    if (pinnedIndex === null || closing) return;
    setClosing(true);
    // animationend 가 오지 않는 경우(백그라운드 탭 등)에도 마무리되도록
    closeTimerRef.current = window.setTimeout(finishClose, 900);
  }

  function togglePlay(i: number) {
    if (pinnedIndex === i && !closing) {
      pendingIndexRef.current = null;
      closeCode();
      return;
    }
    if (pinnedIndex !== null) {
      // 열려 있는(또는 닫히는 중인) 창이 있으면 닫힌 뒤에 열도록 예약만 한다
      pendingIndexRef.current = i;
      closeCode();
      return;
    }
    setClosing(false);
    setPinnedIndex(i);
  }

  // 줄별 진행도 0~1. scroll 모드는 전체 진행도를 줄 수만큼 나눠 순서대로 채운다.
  const lineProgress = lines.map((_, i) =>
    reveal === "type" ? (i < typewriter.doneCount ? 1 : 0) : Math.min(1, Math.max(0, scrollProgress * lines.length - i)),
  );
  const doneCount = lineProgress.filter((p) => p >= 1).length;
  const progress = reveal === "type" ? typewriter.progress : scrollProgress;

  return (
    <div ref={inViewRef}>
      {header?.(progress)}

      {/* 왼쪽: 목록 / 오른쪽: 흐르는 카드 줄. 좁은 화면에서는 위아래로 쌓인다(.about-showcase-layout) */}
      {/* 세로 정렬은 위쪽 기준: 오른쪽이 코드 창으로 길어져도 왼쪽 목록이 움직이지 않는다. 카드 흐름만 alignSelf 로 가운데에 둔다 */}
      <div className="about-showcase-layout" style={{ display: "grid", gap: 40, alignItems: "start" }}>
        <ol ref={scrollRef} style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          {lines.map((line, i) => {
            const done = i < doneCount;
            const typing = reveal === "type" && i === typewriter.currentLine && !typewriter.finished;
            const hovered = hoverIndex === i;
            const pinned = pinnedIndex === i && !closing;
            const wipe = lineProgress[i]; // scroll 모드에서 왼쪽→오른쪽으로 드러난 비율
            return (
              <li
                key={line}
                onMouseEnter={() => done && setHoverIndex(i)}
                onMouseLeave={() => setHoverIndex((current) => (current === i ? null : current))}
                style={{
                  ...mono,
                  display: "flex",
                  alignItems: "baseline",
                  gap: 14,
                  fontSize: "clamp(20px, 2.6vw, 30px)",
                  fontWeight: 700,
                  minHeight: "1.3em",
                  color: done ? "var(--color-text)" : "var(--color-text-muted)",
                  cursor: done ? "pointer" : "default",
                  transform: hovered || pinned ? "translateX(8px)" : "translateX(0)",
                  transition: "transform 0.25s ease, color 0.25s",
                }}
              >
                <span style={{ fontSize: 12, letterSpacing: 2, color: hovered ? "var(--color-text)" : "var(--color-text-muted)", minWidth: 24, transition: "color 0.25s" }}>{String(i + 1).padStart(2, "0")}</span>
                {reveal === "type" ? (
                  <span>
                    {typewriter.typed[i]}
                    {typing && <span className="about-type-cursor">|</span>}
                  </span>
                ) : (
                  // 스크롤에 따라 왼쪽에서 오른쪽으로 닦여 나온다 (clip-path 로 오른쪽을 가렸다가 연다)
                  <span
                    style={{
                      display: "inline-block",
                      clipPath: `inset(-0.2em ${(1 - wipe) * 100}% -0.2em 0)`,
                      transform: `translateX(${(1 - wipe) * -24}px)`,
                      opacity: 0.25 + wipe * 0.75,
                    }}
                  >
                    {line}
                  </span>
                )}
                {playButtons && done && (
                  <button
                    type="button"
                    className={`about-play${pinned ? " is-on" : ""}${hovered || pinned ? " is-visible" : ""}`}
                    aria-label={pinned ? `${line} 고정 해제` : `${line} 카드 고정`}
                    aria-pressed={pinned}
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePlay(i);
                    }}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M6 4v16l14-8z" />
                    </svg>
                  </button>
                )}
              </li>
            );
          })}
        </ol>

        {/* ▷ 로 실행한 기술이 있으면 카드 흐름 대신 설명 창을 보여준다 */}
        {pinnedIndex !== null && code?.[lines[pinnedIndex]] ? (
          <div style={{ minWidth: 0 }}>
            {/* key 로 기술을 구분해, 다른 기술로 바뀔 때 새로 마운트되며 열림 애니메이션이 다시 재생된다 */}
            <FeatureWindow key={lines[pinnedIndex]} title={lines[pinnedIndex]} story={code[lines[pinnedIndex]]} closing={closing} onClose={closeCode} onClosed={finishClose} />
          </div>
        ) : (
        // overflow:hidden 컨테이너라 확대·상승한 카드와 그림자가 잘리지 않도록 위아래 여유를 두고, 음수 마진으로 자리는 그대로 둔다
        <Marquee speed={55} gap={16} focusIndex={focusIndex} style={{ minWidth: 0, alignSelf: "center", padding: "20px 0 44px", margin: "-20px 0 -44px" }}>
          {techs.map((tech, i) => {
            const revealed = i < doneCount;
            const highlighted = focusIndex === i;
            return (
              <div
                key={tech.name}
                className={`about-hover-color${highlighted ? " is-highlighted" : ""}`}
                title={tech.role}
                style={{
                  width: 230,
                  boxSizing: "border-box",
                  padding: "22px 18px",
                  borderRadius: 14,
                  border: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-surface)",
                  opacity: revealed ? 1 : 0,
                  transform: revealed ? (highlighted ? "translateY(-6px) scale(1.04)" : "translateY(0) scale(1)") : "translateY(10px) scale(0.96)",
                  boxShadow: highlighted ? "0 16px 32px rgba(0, 0, 0, 0.12)" : "none",
                  transition: "opacity 0.5s, transform 0.35s, border-color 0.25s, box-shadow 0.35s",
                }}
              >
                <TechLogo src={tech.logo} name={tech.name} size={76} onDark={tech.logoOnDark} />
                <div style={{ marginTop: 14, fontSize: 15, fontWeight: 700 }}>{tech.name}</div>
                <div style={{ marginTop: 5, fontSize: 12.5, lineHeight: 1.55, color: "var(--color-text-muted)", wordBreak: "keep-all", minHeight: "3.1em" }}>{tech.role}</div>
              </div>
            );
          })}
        </Marquee>
        )}
      </div>
    </div>
  );
}

function BackendSection() {
  return (
    <Section id="about-backend">
      <TechShowcase
        techs={BACKEND_TECHS}
        playButtons
        code={BACKEND_FEATURES}
        header={(progress) => (
          <>
            <Eyebrow index="01">BACKEND</Eyebrow>
            {/* 백엔드 워드마크: 타이핑 진행도만큼 왼쪽부터 검게 채워진다 */}
            <div style={{ position: "relative", width: "min(100%, 720px)", marginBottom: 8 }}>
              <img src={backendLogo} alt="Backend" style={{ width: "100%", height: "auto", visibility: "hidden", display: "block" }} />
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  inset: 0,
                  background: `linear-gradient(to right, var(--color-text) ${progress * 100}%, var(--color-border) ${progress * 100}%)`,
                  transition: "background 0.2s linear",
                  WebkitMaskImage: `url(${backendLogo})`,
                  maskImage: `url(${backendLogo})`,
                  WebkitMaskSize: "contain",
                  maskSize: "contain",
                  WebkitMaskRepeat: "no-repeat",
                  maskRepeat: "no-repeat",
                  WebkitMaskPosition: "left center",
                  maskPosition: "left center",
                }}
              />
            </div>
            <p style={{ margin: "0 0 50px", maxWidth: 560, fontSize: 16, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
              Java 21 · Spring Boot 4 기반 REST API. 인증·결제·채용부터 근태·전자결재·사내 채팅까지 18개 도메인으로 나눠 구성했습니다.
            </p>
            <p style={{ margin: "0 0 5px", maxWidth: 560, fontSize: 20, lineHeight: 1.7, color: "var(--color-text)", wordBreak: "keep-all" }}>
              글자 위에 커서를 올리고 Running 시켜보세요!
            </p>
          </>
        )}
      />
    </Section>
  );
}

function FrontendSection() {
  return (
    <Section id="about-frontend" alt>
      <TechShowcase
        techs={FRONTEND_TECHS}
        reveal="scroll"
        header={() => (
          <div style={{ marginBottom: 48 }}>
            <Eyebrow index="02">FRONTEND</Eyebrow>
            <SectionTitle sub="빌드 시점에 타입을 검사하고, 라우트 단위로 코드를 나눠 첫 화면을 가볍게 유지합니다. 목록에 커서를 올려 보세요.">
              React 로 그린 화면.
            </SectionTitle>
          </div>
        )}
      />
    </Section>
  );
}

function DatabaseSection() {
  const [ref, inView] = useInView<HTMLDivElement>(0.4);
  return (
    <Section id="about-database">
      <Reveal>
        <Eyebrow index="03">DATABASE</Eyebrow>
        <SectionTitle sub="Oracle Cloud 사설망의 DB 전용 VM 에 둔 MySQL 8.4 를 두 작업 PC 와 서버가 함께 씁니다. 스키마 변경은 Flyway 마이그레이션으로만 하고, 엔티티와 어긋나면 기동 자체를 막습니다.">
          하나의 진실, MySQL.
        </SectionTitle>
      </Reveal>

      <div style={{ marginTop: 48 }}>
        <ErdDiagram />
      </div>

      {/* 마이그레이션 타임라인 + 운영 메모 */}
      <div ref={ref} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24, marginTop: 40 }}>
        <div style={{ padding: "22px 24px", borderRadius: 14, border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)" }}>
          <div style={{ ...mono, fontSize: 11, letterSpacing: 2, color: "var(--color-text-muted)", marginBottom: 14 }}>FLYWAY MIGRATIONS</div>
          <div style={{ position: "relative", height: 2, backgroundColor: "var(--color-border)", marginBottom: 18 }}>
            <div style={{ position: "absolute", left: 0, top: 0, height: "100%", width: inView ? "100%" : "0%", backgroundColor: "var(--color-text)", transition: "width 1.4s ease" }} />
          </div>
          <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
            {MIGRATIONS.map((m, i) => (
              <li key={m.version} style={{ display: "flex", gap: 12, alignItems: "baseline", opacity: inView ? 1 : 0, transform: inView ? "translateX(0)" : "translateX(-8px)", transition: `opacity 0.5s ${300 + i * 250}ms, transform 0.5s ${300 + i * 250}ms` }}>
                <span style={{ ...mono, fontSize: 13, fontWeight: 800, minWidth: 28 }}>{m.version}</span>
                <span>
                  <span style={{ ...mono, fontSize: 13 }}>{m.title}</span>
                  <span style={{ display: "block", fontSize: 12.5, color: "var(--color-text-muted)", marginTop: 2 }}>{m.desc}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div style={{ padding: "22px 24px", borderRadius: 14, border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)" }}>
          <div style={{ ...mono, fontSize: 11, letterSpacing: 2, color: "var(--color-text-muted)", marginBottom: 14 }}>OPERATIONS</div>
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 8, fontSize: 13.5, lineHeight: 1.6, color: "var(--color-text-muted)" }}>
            <li>
              <b style={{ color: "var(--color-text)" }}>DB 전용 VM</b> MySQL 8.4 · 공인 IP 없이 사설망 · 매일 백업(Object Storage 30일)
            </li>
            <li>
              <b style={{ color: "var(--color-text)" }}>HikariCP</b> 튜닝으로 원격 DB 왕복을 요청당 5회 → 2회로 줄여 응답 0.7s → 0.25s
            </li>
            <li>
              <b style={{ color: "var(--color-text)" }}>ddl-auto: validate</b> — Hibernate 는 검증만, DDL 은 Flyway 만 실행
            </li>
            <li>
              첨부파일은 DB 밖 <b style={{ color: "var(--color-text)" }}>Object Storage</b>(S3 호환)에 두고 경로만 저장, 다운로드는 권한 검사를 거치는 API 로만
            </li>
          </ul>
        </div>
      </div>
    </Section>
  );
}

function CicdSection() {
  return (
    <Section id="about-cicd" alt>
      <Reveal>
        <Eyebrow index="04">CI / CD</Eyebrow>
        <SectionTitle sub="지금 보고 계신 이 페이지도 같은 경로로 배포됐습니다. 각 단계를 눌러 실제 설정을 확인해 보세요.">
          푸시하면 배포됩니다.
        </SectionTitle>
      </Reveal>
      <div style={{ marginTop: 48 }}>
        <PipelineDiagram />
      </div>
    </Section>
  );
}

// ---- 페이지 --------------------------------------------------------------------------------

export function AboutPage() {
  const [activeId, setActiveId] = useState(RAIL[0].id);
  const sectionsRef = useRef<Element[]>([]);

  // 화면 가운데 띠(위아래 45% 를 뺀 영역)에 걸린 섹션을 현재 섹션으로 본다.
  useEffect(() => {
    sectionsRef.current = RAIL.map((item) => document.getElementById(item.id)).filter((el): el is HTMLElement => el !== null);
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveId(entry.target.id);
        });
      },
      { rootMargin: "-45% 0px -45% 0px", threshold: 0 },
    );
    sectionsRef.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div style={{ position: "relative", backgroundColor: "var(--color-bg)", color: "var(--color-text)" }}>
      <Header />
      <CursorGlow />
      <SectionRail items={RAIL} activeId={activeId} />
      <main style={{ position: "relative", zIndex: 1 }}>
        <IntroSection />
        <BackendSection />
        <FrontendSection />
        <DatabaseSection />
        <CicdSection />
        {/* 기술 스트립. 페이지 공통 푸터는 App 에서 붙는다 */}
        <div style={{ borderTop: "1px solid var(--color-border)", padding: "40px 0" }}>
          <div style={{ ...container, ...mono, fontSize: 11, letterSpacing: 2, color: "var(--color-text-muted)", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
            <span>SPRING BOOT · REACT · MYSQL · DOCKER</span>
            <span>BUILT WITH GITHUB ACTIONS → GHCR → ORACLE CLOUD</span>
          </div>
        </div>
      </main>
    </div>
  );
}
