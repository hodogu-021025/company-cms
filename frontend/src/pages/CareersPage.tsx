import { useEffect, useRef, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { Header } from "../components/Header";
import careersHero from "../image/careers_title.webp";
import companyLogo from "../image/company_logo.webp";
import careersImage from "../image/careers_image01.webp";
import careersImage02 from "../image/careers_image02.webp";
import careersImage03 from "../image/careers_image03.webp";
import careersImage04 from "../image/careers_image04.webp";
import { useTheme } from "../theme/ThemeContext";
import { CAREER_GROUPS } from "../data/careerGroups";

// 히어로 높이: 처음 들어왔을 때(위)와 다 줄었을 때(아래)
const HERO_MAX = 600;
const HERO_MIN = 300;

// 스크롤을 내린 만큼 히어로 세로 높이를 줄인다. 다시 올리면 원래 크기로 돌아온다.
// 페이지 전체가 리렌더되지 않도록 state 대신 ref 로 style 을 직접 쓴다 (기능 소개 페이지와 같은 방식).
function useShrinkingHero() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    let frame = 0;
    const apply = () => {
      const el = ref.current;
      if (!el) return;
      // 좁은 화면에서는 처음 높이도 화면 폭에 맞춰 낮춘다
      const max = Math.min(HERO_MAX, Math.round(window.innerWidth * 0.9));
      const min = Math.min(HERO_MIN, max);
      const y = window.scrollY;
      // 히어로가 줄면 문서도 짧아진다. 지금 스크롤 위치를 넘길 만큼 짧아지면 브라우저가 스크롤을 되밀어
      // 높이가 다시 커지는 되먹임이 생기므로, 문서가 이 위치를 유지할 수 있는 높이까지만 줄인다.
      const rest = document.documentElement.scrollHeight - el.getBoundingClientRect().height;
      const keepScrollable = y + window.innerHeight - rest;
      el.style.height = `${Math.min(max, Math.max(min, max - y, keepScrollable))}px`;
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(apply);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    apply();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return ref;
}

// 채용공고. 아직 공고 데이터가 없어 상단 히어로만 둔다. 공고 목록이 생기면 여기서 불러온다.
export function CareersPage() {
  const heroRef = useShrinkingHero();
  const { theme } = useTheme();

  return (
    <div>
      <Header />

      {/* 상단 히어로: 사진을 화면 끝까지 깔고 어두운 막을 덧씌워 흰 글자가 읽히게 한다.
          높이는 useShrinkingHero 가 스크롤에 맞춰 바꾼다 */}
      <section
        ref={heroRef}
        style={{
          position: "relative",
          overflow: "hidden",
          backgroundImage: `url(${careersHero})`,
          backgroundSize: "cover",
          backgroundPosition: "center 50%",
          height: HERO_MAX,
          display: "flex",
          alignItems: "flex-end",
        }}
      >
        <span aria-hidden="true" style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(15, 23, 42, 0.35) 0%, rgba(15, 23, 42, 0.72) 100%)" }} />
        {/* 푸터와 같은 가로 폭(1080px + 좌우 24px 여백) */}
        <div className="page-fade-up" style={{ position: "relative", width: "100%", maxWidth: 1080, margin: "0 auto", padding: "0 24px 10px" }}>
          <h1 style={{ margin: 0, fontSize: "clamp(26px, 4vw, 50px)", lineHeight: 1, color: "#ffffff" }}>채용공고</h1>
          <p style={{ margin: "10px 0 0", fontSize: 20, color: "rgba(255, 255, 255, 0.85)", wordBreak: "keep-all" }}>
            데이터로 일하는 방식을 바꾸는 팀에서 함께할 분을 찾습니다.
          </p>
        </div>
      </section>

      <div className="page-fade-up" style={{ maxWidth: 1080, margin: "0 auto", padding: "40px 24px", display: "flex", flexDirection: "column", gap: 10, animationDelay: "0.15s" }}>
        {/* 로고 + TEAM 제목, 그 아래 점선 구분줄 */}
        <div style={{ display: "flex", alignItems: "center", gap: 14, paddingBottom: 5, marginBottom: 14, borderBottom: "1px solid var(--color-text)" }}>
          <img src={companyLogo} alt="" height={56} style={{ display: "block", filter: theme === "dark" ? "invert(1)" : "none" }} />
          <h2 style={{ margin: 0, position: "relative", top: -2, fontSize: "clamp(34px, 5vw, 40px)", fontWeight: 700, letterSpacing: -1, lineHeight: 2, color: "var(--color-text)" }}>TEAM</h2>
        </div>

        {/* 직군 버튼: 한 행에 하나씩 가로로 길게. 테마의 카드 색(밝으면 흰 배경에 검은 글자). 누르면 그 직군의 공고 목록으로 */}
        {CAREER_GROUPS.map((group) => (
          <Link
            key={group.slug}
            to={`/careers/${group.slug}`}
            className="careers-job-button"
            // 커서 자리에 눌린 자국을 그리고, 그 방향으로 카드를 기울인다 (모양은 index.css)
            onMouseMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const x = e.clientX - box.left;
              const y = e.clientY - box.top;
              e.currentTarget.style.setProperty("--press-x", `${x}px`);
              e.currentTarget.style.setProperty("--press-y", `${y}px`);
              // 커서 쪽 모서리가 뒤로 기울도록 가운데에서 떨어진 만큼(-1~1) 각도를 준다
              const tiltY = ((x - box.width / 2) / (box.width / 2)) * TILT_DEGREES;
              const tiltX = -((y - box.height / 2) / (box.height / 2)) * TILT_DEGREES;
              e.currentTarget.style.setProperty("--tilt-x", `${tiltX.toFixed(2)}deg`);
              e.currentTarget.style.setProperty("--tilt-y", `${tiltY.toFixed(2)}deg`);
            }}
            // 커서가 벗어나면 제자리로 (자국은 hover 가 풀리며 저절로 사라진다)
            onMouseLeave={(e) => {
              e.currentTarget.style.setProperty("--tilt-x", "0deg");
              e.currentTarget.style.setProperty("--tilt-y", "0deg");
            }}
            style={jobButtonStyle}
          >
            <span>{group.name}</span>
          </Link>
        ))}

        {/* 직군 버튼과 소개 이미지 사이 구분선. TEAM 제목 아래 선과 같은 굵기·색. 위아래 간격은 목록 간격(12)+12 로 같게 */}
        <hr style={{ width: "100%", margin: "12px 0 0", border: "none", borderTop: "1px solid var(--color-text)" }} />

        {/* 직군 버튼 아래 소개 이미지. 가로는 버튼과 같은 폭에 맞추고 비율은 원본대로 */}
        <img src={careersImage} alt="" loading="lazy" style={{ display: "block", width: "100%", height: "auto", marginTop: 100, borderRadius: 10 }} />

        <h3 style={{ margin: "28px 0 0", fontSize: "clamp(20px, 2.6vw, 28px)", fontWeight: 700, color: "var(--color-text)" }}>항상 성장하는 기업</h3>

        {/* 소개 사진 02~04. 한 줄에 나란히. 화면이 좁으면 자동으로 줄바꿈된다.
            위 GROW 사진처럼 각 사진 왼쪽에 흰 글자로 키워드(WORK·TEAM·REST)를 얹는다 */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
          {[
            { src: careersImage02, word: "WORK" },
            { src: careersImage03, word: "TEAM" },
            { src: careersImage04, word: "REST" },
          ].map(({ src, word }) => (
            <figure key={src} style={{ position: "relative", margin: 0, borderRadius: 10, overflow: "hidden" }}>
              <img src={src} alt="" loading="lazy" style={{ display: "block", width: "100%", height: "auto" }} />
              <figcaption
                style={{
                  position: "absolute",
                  left: "8%",
                  top: "50%",
                  transform: "translateY(-50%)",
                  fontSize: "clamp(28px, 4vw, 48px)",
                  fontWeight: 400,
                  letterSpacing: "0.02em",
                  lineHeight: 1,
                  color: "#ffffff",
                  textShadow: "0 2px 10px rgba(0, 0, 0, 0.6)",
                  pointerEvents: "none",
                }}
              >
                {word}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}

// 직군 버튼이 커서 쪽으로 기우는 최대 각도
const TILT_DEGREES = 4;

const jobButtonStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  width: "100%",
  boxSizing: "border-box",
  padding: "22px 24px",
  borderRadius: 10,
  // 색(배경·글자·테두리)은 테마에 따라 index.css 의 .careers-job-button 이 정한다
  fontSize: 30,
  fontWeight: 400,
  textDecoration: "none",
};
