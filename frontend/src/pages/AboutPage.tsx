import { useEffect, useState, type CSSProperties } from "react";
import { Header } from "../components/Header";
import springBootLogo from "../image/spring_boot.webp";
import springDataJpaLogo from "../image/spring_data_jpa.webp";
import springSecurityLogo from "../image/spring_security.webp";
import jsonWebTokenLogo from "../image/json_web_token.webp";
import springCacheLogo from "../image/spring_cache.webp";
import gradleLogo from "../image/gradle.webp";
import backendLogo from "../image/backend_logo.webp";
import frontendBackgroundVideo from "../image/frontend_background.mp4";
import backendBackgroundVideo from "../image/backend_background.mp4";
import reactIcon from "../image/react_logo.webp";
import tsIcon from "../image/ts_logo.webp";
import reactRouterIcon from "../image/react_router.webp";
import viteIcon from "../image/vite_logo.webp";

interface Tech {
  name: string;
  role: string;
  // 배지로 보여줄 부가 정보(버전 등). 없으면 배지를 안 그린다.
  detail?: string;
  // 이모지 아이콘. iconImage가 있으면 대신 이걸 무시하고 이미지를 그린다.
  icon?: string;
  // 이모지 대신 실제 로고 이미지를 쓰고 싶은 항목에만 채운다. 있으면 icon(이모지) 대신 이걸 그린다.
  iconImage?: string;
  // 이모지 아이콘 박스 배경 틴트 색. 로고 이미지를 쓰는 항목은 굳이 안 넣어도 된다.
  color?: string;
  upcoming?: boolean;
}

interface CategorySection {
  key: string;
  title: string;
  subtitle: string;
  accent: string;
  techs: Tech[];
}

const sections: CategorySection[] = [
  {
    key: "backend",
    title: "BACKEND",
    subtitle: "",
    accent: "linear-gradient(160deg, #0f172a, #1e3a8a)",
    // BACKEND는 카드 그리드 대신 타이핑 배경/로고로 보여주므로 detail/role/icon/color 같은
    // 카드용 필드는 필요 없다 - 이름만 BACKEND_TECH_NAMES에서 따로 관리한다.
    techs: [],
  },
  {
    key: "frontend",
    title: "FRONTEND",
    subtitle: "React 기반의 반응형 UI",
    accent: "linear-gradient(160deg, #0f172a, #1e40af)",
    techs: [
      { name: "React", role: "컴포넌트 기반 화면 구성", iconImage: reactIcon },
      { name: "TypeScript", role: "API 응답 타입 명시로 런타임 오류 감소", iconImage: tsIcon },
      { name: "React Router", role: "페이지 라우팅과 권한 가드 처리", iconImage: reactRouterIcon },
      { name: "Vite", role: "개발 서버 HMR과 프로덕션 번들링", iconImage: viteIcon },
    ],
  },
  {
    key: "database",
    title: "DATABASE",
    subtitle: "데이터 저장과 조회",
    accent: "linear-gradient(160deg, #0f172a, #1d4ed8)",
    techs: [
      { name: "MySQL", detail: "RDBMS", role: "게시글·문의·회원 정보를 저장하는 관계형 데이터베이스", icon: "🐬", color: "#4479A1" },
    ],
  },
  {
    key: "cicd",
    title: "CI/CD",
    subtitle: "배포와 실행 환경",
    accent: "linear-gradient(160deg, #0f172a, #1e40af)",
    techs: [
      { name: "Nginx", detail: "리버스 프록시", role: "정적 파일 서빙 + /api 요청 프록시", icon: "🌐", color: "#009639" },
      { name: "Docker", detail: "예정", role: "컨테이너 기반 배포 예정", icon: "🐳", color: "#2496ED", upcoming: true },
    ],
  },
];

const DASH_PATTERN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64'%3E%3Cline x1='0' y1='64' x2='24' y2='40' stroke='white' stroke-width='2' stroke-opacity='0.08' stroke-linecap='round'/%3E%3Cline x1='32' y1='32' x2='56' y2='8' stroke='white' stroke-width='2' stroke-opacity='0.08' stroke-linecap='round'/%3E%3C/svg%3E\")";

// 타이핑 효과는 BACKEND 섹션에만 적용한다: 제목에 이어 기술 이름들이 한 줄씩 순서대로 타이핑된다.
const TYPEWRITER_SECTION_INDEX = 0;
const FRONTEND_SECTION_INDEX = 1;
const BACKEND_TECH_NAMES = ["Spring Boot", "Spring Data JPA", "Spring Security", "JSON Web Token", "Spring Cache", "Gradle"];
const BACKEND_TYPED_LINES = [sections[0].title, ...BACKEND_TECH_NAMES];
// 각 줄을 다 타이핑하는 데 필요한 스크롤 거리(vh). 줄이 7개라 전체적으로 스크롤 구간이 꽤 길어진다.
const TYPE_SEGMENT_VH = 45;
// 마지막 줄이 다 나온 뒤에도 잠시 머무를 수 있도록 남겨두는 여유 구간(vh).
// 다음 섹션은 화면 중앙 감지선을 지나는 순간 활성화되는데, 그 지점은 이 섹션의 끝(전체 길이)보다
// 뷰포트 절반 정도 앞서 온다. 그래서 체감 여유 시간을 확보하려면 실제 원하는 여유보다 훨씬 더 큰
// 값을 잡아야 한다 (대략 "원하는 여유 + 뷰포트 55%").
const TYPE_TAIL_VH = 130;
const BACKEND_HEIGHT_VH = BACKEND_TYPED_LINES.length * TYPE_SEGMENT_VH + TYPE_TAIL_VH;

// BACKEND는 타이핑 애니메이션을 볼 시간이 필요해서 다른 섹션보다 스크롤 구간을 길게 잡는다.
const SECTION_HEIGHTS_VH = [BACKEND_HEIGHT_VH, 90, 90, 90];
const SECTION_TOPS_VH = SECTION_HEIGHTS_VH.reduce<number[]>((acc, _height, i) => {
  acc.push(i === 0 ? 0 : acc[i - 1] + SECTION_HEIGHTS_VH[i - 1]);
  return acc;
}, []);
const TOTAL_HEIGHT_VH = SECTION_HEIGHTS_VH.reduce((sum, h) => sum + h, 0);

const buttonStyle: CSSProperties = {
  position: "relative",
  marginTop: 32,
  padding: "12px 28px",
  borderRadius: 999,
  fontSize: 14,
  fontWeight: 700,
  letterSpacing: 0.5,
  color: "#ffffff",
  backgroundColor: "rgba(255, 255, 255, 0.12)",
  border: "1px solid rgba(255, 255, 255, 0.4)",
  cursor: "pointer",
  transition: "background-color 0.2s",
};

// 스크롤 위치(scrollY)에서 화면 정중앙 감지선이 몇 번째 섹션 안에 있는지 직접 계산한다.
// 예전엔 IntersectionObserver로 이걸 판단했는데, 섹션 경계에서 스크롤 방향을 빠르게 바꾸면
// 옵저버의 진입/이탈 이벤트가 비동기로 뒤섞여서 activeIndex가 잘못된 값에 멈춰버리는(화면이
// 안 바뀌는) 문제가 있었다. scrollY로부터 매번 동기적으로 다시 계산하면 이 레이스가 없어진다.
function sectionIndexAtScroll(scrollY: number, innerH: number): number {
  const centerY = scrollY + innerH / 2;
  for (let i = 0; i < SECTION_TOPS_VH.length; i++) {
    const bottomPx = ((SECTION_TOPS_VH[i] + SECTION_HEIGHTS_VH[i]) / 100) * innerH;
    if (centerY < bottomPx) return i;
  }
  return SECTION_TOPS_VH.length - 1;
}

export function AboutPage() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  // 실제 scrollY. 각 줄의 타이핑 진행도와 활성 섹션 모두 렌더링 시점에 이 값으로부터 계산한다.
  const [backendScrollY, setBackendScrollY] = useState(0);

  useEffect(() => {
    function onScroll() {
      const innerH = window.innerHeight || 800;
      setActiveIndex(sectionIndexAtScroll(window.scrollY, innerH));
      setBackendScrollY(window.scrollY);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // BACKEND_TYPED_LINES[i]의 타이핑 진행도(0~1). i=0은 제목, i=1..은 기술 이름 줄.
  function typedLineProgress(lineIndex: number) {
    const innerH = typeof window === "undefined" ? 800 : window.innerHeight;
    const sectionTopPx = (SECTION_TOPS_VH[TYPEWRITER_SECTION_INDEX] / 100) * innerH;
    const segmentPx = (TYPE_SEGMENT_VH / 100) * innerH;
    const segmentStart = sectionTopPx + lineIndex * segmentPx;
    return Math.min(1, Math.max(0, (backendScrollY - segmentStart) / segmentPx));
  }

  // BACKEND 섹션 전체를 스크롤하는 동안의 진행도(0~1). 로고 색상을 여기에 맞춰 서서히 바꾼다.
  function backendSectionProgress() {
    const innerH = typeof window === "undefined" || !window.innerHeight ? 800 : window.innerHeight;
    const sectionTopPx = (SECTION_TOPS_VH[TYPEWRITER_SECTION_INDEX] / 100) * innerH;
    const sectionHeightPx = (BACKEND_HEIGHT_VH / 100) * innerH;
    return Math.min(1, Math.max(0, (backendScrollY - sectionTopPx) / sectionHeightPx));
  }


  function toggle(key: string) {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div>
      <Header />

      <div style={{ position: "relative", height: `${TOTAL_HEIGHT_VH}vh` }}>
        <div style={{ position: "sticky", top: 0, height: "100vh", overflow: "hidden" }}>
          {/* FRONTEND/DATABASE/CI-CD는 같은 배경 영상을 공유한다. 섹션마다 각자 <video>를 따로 두면
              하나씩 독립적으로 디코딩·재생을 시작해서, 스크롤로 섹션이 바뀔 때 재생 위치가 서로 어긋나
              뚝뚝 끊기듯 보인다. 영상 엘리먼트 자체는 하나만 두고 활성 구간에서만 보이도록
              opacity로 전환하면, 실제로는 하나의 영상이 계속 이어서 재생되는 상태를 유지한다. */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 0,
              opacity: activeIndex >= FRONTEND_SECTION_INDEX ? 1 : 0,
              transition: "opacity 0.9s ease",
              pointerEvents: "none",
            }}
          >
            <video
              src={frontendBackgroundVideo}
              autoPlay
              loop
              muted
              playsInline
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
            />
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "linear-gradient(180deg, rgba(15, 23, 42, 0.55), rgba(15, 23, 42, 0.35))",
              }}
            />
          </div>

          {/* 스크롤 유도 문구: 첫 화면에서만 보이고, 스크롤을 시작하면 사라진다 */}
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 28,
              zIndex: 5,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 6,
              color: "rgba(255, 255, 255, 0.85)",
              fontSize: 13,
              fontWeight: 600,
              letterSpacing: 0.5,
              textShadow: "0 1px 8px rgba(0, 0, 0, 0.4)",
              opacity: backendScrollY < 120 ? 1 : 0,
              transform: backendScrollY < 120 ? "translateY(0)" : "translateY(12px)",
              transition: "opacity 0.4s ease, transform 0.4s ease",
              pointerEvents: "none",
            }}
          >
            <span>스크롤을 내려 기술 스택을 살펴보세요</span>
            <span style={{ fontSize: 20, lineHeight: 1, animation: "features-bounce 1.6s ease-in-out infinite" }}>↓</span>
          </div>

          {sections.map((section, index) => {
            const isActive = activeIndex === index;
            const isExpanded = !!expanded[section.key];
            const logoProgress = isActive && index === TYPEWRITER_SECTION_INDEX ? backendSectionProgress() : 0;
            return (
              <div
                key={section.key}
                style={{
                  position: "absolute",
                  inset: 0,
                  zIndex: 1,
                  background: index === TYPEWRITER_SECTION_INDEX ? section.accent : "transparent",
                  opacity: isActive ? 1 : 0,
                  transition: "opacity 0.9s ease",
                  pointerEvents: isActive ? "auto" : "none",
                }}
              >
                {index === TYPEWRITER_SECTION_INDEX && (
                  <>
                    <video
                      src={backendBackgroundVideo}
                      autoPlay
                      loop
                      muted
                      playsInline
                      onLoadedMetadata={(e) => {
                        e.currentTarget.playbackRate = 1.2;
                      }}
                      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        background: "linear-gradient(180deg, rgba(15, 23, 42, 0.55), rgba(15, 23, 42, 0.35))",
                      }}
                    />
                  </>
                )}

                {index === TYPEWRITER_SECTION_INDEX && (
                  <div
                    style={{
                      position: "absolute",
                      bottom: "20vh",
                      left: "4vw",
                      right: "4.5vw",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "0vw",
                      pointerEvents: "none",
                    }}
                  >
                    {[
                      { src: springBootLogo, lineIndex: 1 },
                      { src: springDataJpaLogo, lineIndex: 2 },
                      { src: springSecurityLogo, lineIndex: 3 },
                      { src: jsonWebTokenLogo, lineIndex: 4 },
                      { src: springCacheLogo, lineIndex: 5 },
                      // Gradle 로고만 원본 다색 대신 단색(#004956)으로 물들여서 보여준다.
                      { src: gradleLogo, lineIndex: 6, color: "#004956" },
                    ].map(({ src, lineIndex, color }) => {
                      const revealed = isActive && typedLineProgress(lineIndex) >= 1;
                      const wrapperStyle: CSSProperties = {
                        width: "clamp(110px, 12vw, 300px)",
                        maxWidth: "15vw",
                        height: "auto",
                        flexShrink: 1,
                        opacity: revealed ? 1 : 0,
                        transform: revealed ? "translateX(0)" : "translateX(-40vw)",
                        transition: "transform 1s ease, opacity 1s ease",
                      };

                      if (!color) {
                        return <img key={src} src={src} alt="" style={wrapperStyle} />;
                      }

                      return (
                        <span key={src} style={{ ...wrapperStyle, display: "inline-block", position: "relative" }}>
                          {/* 색을 입힌 마스크로 그리고, 이 img는 투명하게 남겨 두어 원본 비율대로 박스 크기만 잡는다 */}
                          <img src={src} alt="" style={{ width: "100%", height: "auto", visibility: "hidden" }} />
                          <span
                            style={{
                              position: "absolute",
                              inset: 0,
                              backgroundColor: color,
                              WebkitMaskImage: `url(${src})`,
                              maskImage: `url(${src})`,
                              WebkitMaskSize: "contain",
                              maskSize: "contain",
                              WebkitMaskRepeat: "no-repeat",
                              maskRepeat: "no-repeat",
                              WebkitMaskPosition: "center",
                              maskPosition: "center",
                            }}
                          />
                        </span>
                      );
                    })}
                  </div>
                )}

                <div style={{ position: "absolute", inset: 0, backgroundImage: DASH_PATTERN, backgroundSize: "64px 64px" }} />

                {index === TYPEWRITER_SECTION_INDEX &&
                  (() => {
                    const techLines = BACKEND_TYPED_LINES.slice(1);
                    const half = Math.ceil(techLines.length / 2);
                    const columns = [
                      { lines: techLines.slice(0, half), startIndex: 1, align: "flex-start" as const },
                      { lines: techLines.slice(half), startIndex: 1 + half, align: "flex-end" as const },
                    ];
                    return (
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          zIndex: 0,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          paddingTop: "35vh",
                          paddingLeft: "4vw",
                          paddingRight: "4vw",
                          overflow: "hidden",
                          pointerEvents: "none",
                        }}
                      >
                        {columns.map((column, columnIndex) => (
                          <div
                            key={columnIndex}
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              alignItems: column.align,
                              gap: "1.5vh",
                            }}
                          >
                            {column.lines.map((line, lineOffset) => {
                              const lineIndex = column.startIndex + lineOffset;
                              const progress = isActive ? typedLineProgress(lineIndex) : 0;
                              const shown = line.slice(0, Math.round(progress * line.length));
                              return (
                                <div
                                  key={line}
                                  style={{
                                    fontSize: "clamp(24px, 5vw, 55px)",
                                    fontWeight: 800,
                                    letterSpacing: 1,
                                    color: "rgba(255, 255, 255, 0.6)",
                                    minHeight: "1.2em",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {shown}
                                  {progress > 0 && progress < 1 && <span className="about-type-cursor">|</span>}
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    zIndex: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: index === TYPEWRITER_SECTION_INDEX ? "flex-start" : "center",
                    textAlign: "center",
                    padding: index === TYPEWRITER_SECTION_INDEX ? "15fvh 24px 40px" : "40px 24px",
                    // overflowY: "auto"를 쓰면 이 안의 콘텐츠(펼친 기술 스택 카드 포함)가 화면 높이를 살짝만
                    // 넘어도 마우스 휠 스크롤이 이 div에 먼저 먹혀버려서(스크롤 체이닝) 바깥의 커스텀 섹션
                    // 전환용 페이지 스크롤이 전혀 진행되지 않는다 - 화면이 멈춘 것처럼 보이는 원인이었다.
                    // 기술 스택 그리드는 이미 자체 maxHeight+overflow:hidden으로 제한돼 있어 여기서 다시
                    // 스크롤 가능하게 만들 필요가 없다.
                  }}
                >
                  <h2
                    style={{
                      fontSize: "clamp(36px, 6vw, 60px)",
                      fontWeight: 800,
                      margin: "0 0 16px",
                      color: "#ffffff",
                      letterSpacing: 1,
                      textShadow: "0 4px 24px rgba(0, 0, 0, 0.25)",
                      minHeight: "1.2em",
                    }}
                  >
                    {index === TYPEWRITER_SECTION_INDEX ? (
                      <span style={{ position: "relative", display: "inline-block", width: "clamp(300px, 100%, 1595px)" }}>
                        {/* 로고 원본이 가로로 매우 긴 이미지(약 10:1)라 높이가 아니라 너비 기준으로 크기를 잡아야
                            화면 밖으로 넘치지 않는다. 실제 로고는 마스크로 그리고, 이 img는 투명하게 남겨 두어
                            로고 원본 비율대로 박스 크기만 잡는다. */}
                        <img src={backendLogo} alt="Backend" style={{ width: "100%", height: "auto", visibility: "hidden" }} />
                        <span
                          style={{
                            position: "absolute",
                            inset: 0,
                            // 왼쪽부터 오른쪽으로 파란색이 채워지는 스윕 효과: 진행도(%) 지점에서 색이 뚝 끊기는
                            // 하드 스톱 그라디언트를 만들고, 그 지점을 스크롤에 따라 오른쪽으로 밀어낸다.
                            background: `linear-gradient(to right, #4169E1 ${logoProgress * 120}%, #94a3b8 ${logoProgress * 100}%)`,
                            WebkitMaskImage: `url(${backendLogo})`,
                            maskImage: `url(${backendLogo})`,
                            WebkitMaskSize: "contain",
                            maskSize: "contain",
                            WebkitMaskRepeat: "no-repeat",
                            maskRepeat: "no-repeat",
                            WebkitMaskPosition: "center",
                            maskPosition: "center",
                          }}
                        />
                      </span>
                    ) : (
                      section.title
                    )}
                  </h2>
                  <p style={{ fontSize: 16, margin: 0, maxWidth: 480, color: "rgba(255, 255, 255, 0.75)", wordBreak: "keep-all" }}>
                    {section.subtitle}
                  </p>

                  {index !== TYPEWRITER_SECTION_INDEX && (
                    <>
                      <button type="button" style={buttonStyle} onClick={() => toggle(section.key)}>
                        {isExpanded ? "기술 스택 닫기 ▴" : "기술 스택 보기 ▾"}
                      </button>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                          gap: 12,
                          width: "100%",
                          maxWidth: 1300,
                          marginTop: isExpanded ? 35 : 0,
                          maxHeight: isExpanded ? 480 : 0,
                          opacity: isExpanded ? 1 : 0,
                          overflow: "hidden",
                          transition: "max-height 0.5s ease, opacity 0.4s ease, margin-top 0.5s ease",
                        }}
                      >
                        {section.techs.map((tech) => (
                          <div
                            key={tech.name}
                            style={{
                              display: "flex",
                              flexDirection: tech.iconImage ? "column" : "row",
                              alignItems: "center",
                              gap: tech.iconImage ? 20 : 20,
                              padding: tech.iconImage ? "120px 16px" : "14px 16px",
                              borderRadius: 12,
                              textAlign: tech.iconImage ? "center" : "left",
                              backgroundColor: "rgba(255, 255, 255, 0.8)",
                              border: tech.upcoming ? "1px dashed rgba(255, 255, 255, 0.35)" : "1px solid rgba(255, 255, 255, 0.16)",
                              opacity: tech.upcoming ? 0.7 : 1,
                            }}
                          >
                            <div
                              style={{
                                flexShrink: 0,
                                width: tech.iconImage ? "clamp(64px, 8vw, 96px)" : 40,
                                height: tech.iconImage ? "clamp(64px, 8vw, 96px)" : 40,
                                borderRadius: tech.iconImage ? 16 : 9,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: 20,
                                backgroundColor: tech.color ? `${tech.color}33` : "transparent",
                              }}
                            >
                              {tech.iconImage ? (
                                <img
                                  src={tech.iconImage}
                                  alt=""
                                  style={{ width: "150%", height: "150%", objectFit: "contain" }}
                                />
                              ) : (
                                tech.icon
                              )}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "baseline",
                                  justifyContent: tech.iconImage ? "center" : "flex-start",
                                  gap: 6,
                                  flexWrap: "wrap",
                                }}
                              >

                                <strong style={{ fontSize: 30, color: tech.iconImage ? "#4169E1" : "#ffffff" }}>{tech.name}</strong>
                                {tech.detail && (
                                  <span style={{ fontSize: 11, fontWeight: 600, color: "rgba(255, 255, 255, 0.55)" }}>{tech.detail}</span>
                                )}
                                {tech.upcoming && (
                                  <span
                                    style={{
                                      fontSize: 10,
                                      fontWeight: 700,
                                      padding: "1px 6px",
                                      borderRadius: 999,
                                      border: "1px solid rgba(255, 255, 255, 0.4)",
                                      color: "rgba(255, 255, 255, 0.8)",
                                    }}
                                  >
                                    예정
                                  </span>
                                )}
                              </div>
                              <p style={{ margin: "3px 0 0", fontSize: 14, color: "rgba(108, 108, 108, 1)", lineHeight: 1.4, wordBreak: "keep-all" }}>
                                {tech.role}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}

          <div style={{ position: "absolute", bottom: 40, left: "50%", transform: "translateX(-50%)", display: "flex", gap: 16 }}>
            {sections.map((section, index) => (
              <span
                key={section.key}
                style={{
                  width: activeIndex === index ? 56 : 16,
                  height: 16,
                  borderRadius: 999,
                  backgroundColor: activeIndex === index ? "#ffffff" : "rgba(255, 255, 255, 0.35)",
                  transition: "width 0.4s ease, background-color 0.4s ease",
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
