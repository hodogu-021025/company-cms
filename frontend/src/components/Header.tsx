import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import logoIcon from "../image/logo-icon.png";
import logoWordmark from "../image/logo-wordmark.png";
import darkModeIcon from "../image/darkmode_logo.png";
import lightModeIcon from "../image/lightmode_logo.png";
import companyView from "../image/company_view-thumb.png";
import dummyImage from "../image/dummy_image.png";
import loginLogo from "../image/login_logo.png";
import { isAdmin } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../theme/ThemeContext";

export function Header() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  // 현재 마우스가 올라간 메뉴 추적 (null이 아니면 하단 통합 패널이 열림)
  const [hoveredMenu, setHoveredMenu] = useState<string | null>(null);

  // 패널에 표시할 메뉴. hoveredMenu가 null이 돼도(마우스가 빠져나가도) 바로 비우지 않고
  // 마지막 내용을 유지해서, 닫히는 슬라이드 애니메이션 동안 내용이 먼저 사라지지 않게 한다.
  const [panelContent, setPanelContent] = useState<string | null>(null);
  useEffect(() => {
    if (hoveredMenu) setPanelContent(hoveredMenu);
  }, [hoveredMenu]);

  // 로그인/로그아웃 버튼 바로 왼쪽에 오도록 두 분기 모두에서 재사용
  const themeToggleButton = (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="다크/라이트 모드 전환"
      title="다크/라이트 모드 전환"
      style={{
        background: "none",
        border: "none",
        borderRadius: "6px",
        width: 32,
        height: 32,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        padding: 0,
      }}
    >
      <img
        src={theme === "dark" ? lightModeIcon : darkModeIcon}
        alt=""
        width={32}
        height={32}
        style={{ filter: theme === "dark" ? "invert(1)" : "none" }}
      />
    </button>
  );

  return (
    <>
      <header
        style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "2px clamp(16px, 10vw, 200px)",
        backgroundColor: "var(--color-surface)",
        borderBottom: hoveredMenu ? "none" : "1px solid var(--color-border)",
        position: "relative",
        zIndex: 100,
      }}
      onMouseLeave={() => setHoveredMenu(null)}
    >
      {/* 1. 좌측 로고 영역 */}
      <Link to="/" style={{ display: "flex", alignItems: "center", gap: "8px", textDecoration: "none" }}>
        <img src={logoIcon} alt="" height={56} />
        <img
          src={logoWordmark}
          alt="Company"
          height={48}
          style={{ marginTop: "9px", filter: theme === "dark" ? "invert(1)" : "none" }}
        />
      </Link>

      {/* 2. 중앙 네비게이션 바 (GNB) */}
      <nav style={{ display: "flex", gap: "60px", alignItems: "center", height: "100%" }}>

        {/* '소개' 메뉴 */}
        <div
          style={{ position: "relative", display: "flex", justifyContent: "center", padding: "24px 0" }}
          onMouseEnter={() => setHoveredMenu("about")}
        >
          <Link
            to="/about"
            style={{
              textDecoration: "none",
              color: hoveredMenu === "about" ? "var(--color-primary)" : "var(--color-text)",
              fontWeight: 600,
              fontSize: "22px",
              transition: "color 0.2s"
            }}
          >
            소개
          </Link>

          {/* 활성 메뉴 표시용 밑줄 */}
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: "3px",
              backgroundColor: hoveredMenu === "about" ? "var(--color-primary)" : "transparent",
              transition: "background-color 0.2s",
            }}
          />

          {/* 목록 명(소개) 바로 아래에 뜨는 세부 메뉴. 메가 패널과 같은 방식(항상 마운트 + opacity/transform 트랜지션)으로
              애니메이션을 맞춘다 - 조건부 렌더링이면 트랜지션 없이 바로 나타나 버린다. */}
          <div
            style={{
              position: "absolute",
              top: "100%",
              left: "50%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "16px",
              paddingTop: "24px",
              minWidth: "120px",
              zIndex: 51,
              opacity: hoveredMenu === "about" ? 1 : 0,
              transform: hoveredMenu === "about" ? "translateX(-50%) translateY(0)" : "translateX(-50%) translateY(-12px)",
              transition: "opacity 0.5s ease, transform 0.5s ease",
              pointerEvents: hoveredMenu === "about" ? "auto" : "none",
            }}
          >
              <Link
                to="/about/"
                style={{ textDecoration: "none", color: "var(--color-text)", fontSize: "16px", fontWeight: 500, transition: "color 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
              >
                회사 소개
              </Link>
              <Link
                to="/about/location"
                style={{ textDecoration: "none", color: "var(--color-text)", fontSize: "16px", fontWeight: 500, transition: "color 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
              >
                오시는 길
              </Link>
          </div>
        </div>

        {/* '공지' 메뉴 */}
        <div
          style={{ position: "relative", display: "flex", justifyContent: "center", padding: "24px 0" }}
          onMouseEnter={() => setHoveredMenu("notices")}
        >
          <Link
            to="/notices"
            style={{
              textDecoration: "none",
              color: hoveredMenu === "notices" ? "var(--color-primary)" : "var(--color-text)",
              fontWeight: 600,
              fontSize: "22px",
              transition: "color 0.2s"
            }}
          >
            공지
          </Link>

          {/* 활성 메뉴 표시용 밑줄 */}
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: "3px",
              backgroundColor: hoveredMenu === "notices" ? "var(--color-primary)" : "transparent",
              transition: "background-color 0.2s",
            }}
          />

          <div
            style={{
              position: "absolute",
              top: "100%",
              left: "50%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              paddingTop: "24px",
              minWidth: "120px",
              zIndex: 51,
              opacity: hoveredMenu === "notices" ? 1 : 0,
              transform: hoveredMenu === "notices" ? "translateX(-50%) translateY(0)" : "translateX(-50%) translateY(-12px)",
              transition: "opacity 0.5s ease, transform 0.5s ease",
              pointerEvents: hoveredMenu === "notices" ? "auto" : "none",
            }}
          >
              <Link
                to="/notices"
                style={{ textDecoration: "none", color: "var(--color-text)", fontSize: "16px", fontWeight: 500, transition: "color 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
              >
                공지사항
              </Link>
          </div>
        </div>

        {/* '문의' 메뉴 */}
        <div
          style={{ position: "relative", display: "flex", justifyContent: "center", padding: "24px 0" }}
          onMouseEnter={() => setHoveredMenu("inquiries")}
        >
          <Link
            to="/inquiries/new"
            style={{
              textDecoration: "none",
              color: hoveredMenu === "inquiries" ? "var(--color-primary)" : "var(--color-text)",
              fontWeight: 600,
              fontSize: "22px",
              transition: "color 0.2s"
            }}
          >
            문의
          </Link>

          {/* 활성 메뉴 표시용 밑줄 */}
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: "3px",
              backgroundColor: hoveredMenu === "inquiries" ? "var(--color-primary)" : "transparent",
              transition: "background-color 0.2s",
            }}
          />

          <div
            style={{
              position: "absolute",
              top: "100%",
              left: "50%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "16px",
              paddingTop: "24px",
              minWidth: "120px",
              zIndex: 51,
              opacity: hoveredMenu === "inquiries" ? 1 : 0,
              transform: hoveredMenu === "inquiries" ? "translateX(-50%) translateY(0)" : "translateX(-50%) translateY(-12px)",
              transition: "opacity 0.5s ease, transform 0.5s ease",
              pointerEvents: hoveredMenu === "inquiries" ? "auto" : "none",
            }}
          >
              <Link
                to="/inquiries/new"
                style={{ textDecoration: "none", color: "var(--color-text)", fontSize: "16px", fontWeight: 500, transition: "color 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
              >
                문의하기
              </Link>
              <Link
                to="/inquiries/history"
                style={{ textDecoration: "none", color: "var(--color-text)", fontSize: "16px", fontWeight: 500, transition: "color 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
              >
                문의목록
              </Link>
              <Link
                to="/inquiries/history"
                style={{ textDecoration: "none", color: "var(--color-text)", fontSize: "16px", fontWeight: 500, transition: "color 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
              >
                My 문의
              </Link>
          </div>
        </div>

        {/* '게시판' 메뉴: 서브메뉴 없는 단순 링크라 다른 항목들의 메가 패널 시스템에는 안 묶었다 */}
        <Link
          to="/board"
          style={{ textDecoration: "none", color: "var(--color-text)", fontWeight: 600, fontSize: "22px", transition: "color 0.2s" }}
          onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
          onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
        >
          게시판
        </Link>
      </nav>

      {/* 3. 우측 유저 컨트롤 영역 */}
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        {user ? (
          <>
            {isAdmin(user) && (
              <Link
                to="/admin/inquiries"
                style={{
                  fontSize: "14px",
                  color: "var(--color-text-muted)",
                  textDecoration: "none",
                  fontWeight: 500,
                }}
              >
                문의 관리
              </Link>
            )}
            <span style={{ fontSize: "14px", color: "var(--color-text)", fontWeight: 600 }}>
              {user.username}님
            </span>
            {themeToggleButton}
            <button
              type="button"
              onClick={logout}
              style={{
                backgroundColor: "var(--color-button-bg)",
                color: "var(--color-text)",
                border: "1px solid var(--color-border)",
                borderRadius: "6px",
                padding: "6px 12px",
                fontSize: "14px",
                fontWeight: 500,
                cursor: "pointer",
                transition: "background-color 0.2s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--color-button-bg-hover)")}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "var(--color-button-bg)")}
            >
              로그아웃
            </button>
          </>
        ) : (
          <>
            {themeToggleButton}
            <Link
            to="/login"
            aria-label="로그인"
            title="로그인"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 32,
              height: 32,
              textDecoration: "none",
            }}
          >
            <img
              src={loginLogo}
              alt=""
              width={32}
              height={32}
              style={{ filter: theme === "dark" ? "invert(1)" : "none" }}
            />
            </Link>
          </>
        )}
      </div>

      {/* 4. 확장 메가 메뉴 패널 (좌측에 소제목, '소개'는 그 아래에 사진 추가 노출)
          hoveredMenu가 null이어도 언마운트하지 않고 opacity/transform만 토글해야
          슬라이드다운 트랜지션이 재생된다 (조건부 렌더링이면 트랜지션 없이 바로 나타남/사라짐). */}
      <div
        style={{
          position: "absolute",
          top: "100%",
          left: 0,
          width: "100%",
          backgroundColor: "var(--color-surface)",
          borderTop: "1px solid var(--color-border)",
          borderBottom: "1px solid var(--color-border)",
          boxShadow: "0 8px 16px rgba(0,0,0,0.03)",
          zIndex: 50,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: "16px",
          padding: "24px clamp(16px, 10vw, 200px)", // 헤더의 좌우 여백과 맞춰 소제목이 로고 라인에 정렬되도록 설정
          opacity: hoveredMenu ? 1 : 0,
          transform: hoveredMenu ? "translateY(0)" : "translateY(-12px)",
          transition: "opacity 0.5s ease, transform 0.5s ease",
          pointerEvents: hoveredMenu ? "auto" : "none",
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: "22px",
            fontWeight: 700,
            color: "var(--color-text)",
            transition: "color 0.2s"
          }}
        >
          {panelContent === "about" && "소개"}
          {panelContent === "notices" && "공지"}
          {panelContent === "inquiries" && "문의"}
        </h3>

        {panelContent === "about" && (
          <img
            src={companyView}
            alt="회사 전경"
            style={{ width: "240px", height: "300px", borderRadius: "6px", objectFit: "cover" }}
          />
        )}
        {panelContent === "notices" && (
          <img
            src={dummyImage}
            alt="기본 이미지"
            style={{ width: "240px", height: "300px", borderRadius: "6px", objectFit: "cover" }}
          />
        )}
        {panelContent === "inquiries" && (
          <img
            src={dummyImage}
            alt="기본 이미지"
            style={{ width: "240px", height: "300px", borderRadius: "6px", objectFit: "cover" }}
          />
        )}
      </div>
      </header>

      {/* 5. 패널이 열려있는 동안 아래쪽 페이지 내용을 흐리게 처리하는 배경 오버레이.
          header 바깥의 형제 요소라서 header(z-index:100)와 패널(z-index:50)은 그 위에 또렷하게 남고,
          그보다 z-index가 낮은 페이지 본문만 블러 처리된다. 클릭/호버는 그대로 통과시켜야
          header의 mouseleave로 닫히는 기존 동작이 안 깨진다. */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 40,
          backdropFilter: hoveredMenu ? "blur(8px)" : "blur(0px)",
          WebkitBackdropFilter: hoveredMenu ? "blur(8px)" : "blur(0px)",
          backgroundColor: hoveredMenu ? "rgba(0,0,0,0.2)" : "rgba(0,0,0,0)",
          transition: "backdrop-filter 0.5s ease, background-color 0.5s ease",
          pointerEvents: "none",
        }}
      />
    </>
  );
}