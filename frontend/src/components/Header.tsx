import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import companyLogo from "../image/company_logo.webp";
import companyName from "../image/company_name.webp";
import darkModeIcon from "../image/darkmode_logo.webp";
import lightModeIcon from "../image/lightmode_logo.webp";
import companyView from "../image/company_view-thumb.webp";
import inquiriesLogo from "../image/inquiries_logo.webp";
import functionLogo from "../image/function_logo.webp";
import subscribeLogo from "../image/subscribe_logo.webp";
import loginLogo from "../image/login_logo.webp";
import { isAdmin, isEmployee, isMember } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../theme/ThemeContext";

// 로그인 상태와 권한에 따른 등급 표시. 비회원(비로그인)은 이 함수를 안 거치고 별도로 처리한다.
function roleLabel(user: Parameters<typeof isAdmin>[0]): string {
  if (isAdmin(user)) return "관리자";
  if (isEmployee(user)) return "직원";
  if (isMember(user)) return "회원";
  return "";
}

const mobileLinkStyle: CSSProperties = {
  textDecoration: "none",
  color: "var(--color-text)",
  fontWeight: 600,
  fontSize: "16px",
  padding: "10px 4px",
};

const mobileSubLinkStyle: CSSProperties = {
  ...mobileLinkStyle,
  fontWeight: 500,
  fontSize: "14px",
  color: "var(--color-text-muted)",
  padding: "8px 4px 8px 16px",
};

export function Header() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  // 현재 마우스가 올라간 메뉴 추적 (null이 아니면 하단 통합 패널이 열림)
  const [hoveredMenu, setHoveredMenu] = useState<string | null>(null);

  // 패널에 표시할 메뉴. hoveredMenu가 null이 돼도(마우스가 빠져나가도) 바로 비우지 않고
  // 마지막 내용을 유지해서, 닫히는 슬라이드 애니메이션 동안 내용이 먼저 사라지지 않게 한다.
  const [panelContent, setPanelContent] = useState<string | null>(null);
  function openMenu(menu: string) {
    setHoveredMenu(menu);
    setPanelContent(menu);
  }
  // 세부 메뉴(기능소개/요금제/...)는 메가 패널이 거의 다 내려온 뒤에 나타나야 페이지 내용 위에
  // 먼저 떠 보이지 않는다. 열릴 때만 살짝 늦추고, 마우스가 빠져나가 닫힐 때는 바로 사라진다.
  const subMenuTransition = hoveredMenu
    ? "opacity 0.3s ease 0.25s, transform 0.3s ease 0.25s"
    : "opacity 0.25s ease, transform 0.25s ease";

  // 모바일 햄버거 메뉴 열림 상태. 데스크탑의 hover 메가메뉴는 터치 기기에서 의미가 없어서
  // 모바일에서는 이 상태로 여닫는 별도의 세로 드롭다운을 쓴다.
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  function closeMobileMenu() {
    setMobileMenuOpen(false);
  }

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
        width={25}
        height={25}
        style={{ filter: theme === "dark" ? "invert(1)" : "none" }}
      />
    </button>
  );

  return (
    <>
      <header
        style={{
        display: "grid",
        // 좌측 로고와 우측 유저 컨트롤의 너비가 서로 달라도(특히 로그인 여부에 따라 오른쪽 폭이 변함)
        // 가운데 nav가 항상 화면 정중앙에 오도록 3열 그리드로 배치한다. justify-content: space-between이면
        // 가운데 항목이 두 옆 요소의 너비 차이만큼 한쪽으로 쏠려 보였다.
        gridTemplateColumns: "1fr auto 1fr",
        alignItems: "center",
        padding: "0px clamp(16px, 4vw, 200px)",
        backgroundColor: "var(--color-surface)",
        borderBottom: hoveredMenu ? "none" : "1px solid var(--color-border)",
        position: "relative",
        zIndex: 100,
      }}
      onMouseLeave={() => setHoveredMenu(null)}
    >
      {/* 1. 좌측 로고 영역 */}
      <Link to="/" style={{ display: "flex", alignItems: "center", gap: "8px", textDecoration: "none", justifySelf: "start", minWidth: 0 }}>
        <img src={companyLogo} alt="" height={40} style={{ filter: theme === "dark" ? "invert(1)" : "none" }} />
        <img
          src={companyName}
          alt="Company"
          height={20}
          style={{ marginBottom: "1px", filter: theme === "dark" ? "invert(1)" : "none" }}
        />
      </Link>

      {/* 2. 중앙 네비게이션 바 (GNB) - 호버로 여닫는 메가메뉴라 터치 기기에서는 못 써서 모바일에서 숨긴다 */}
      <nav
        className="responsive-hide-mobile"
        style={{ display: "flex", gap: "clamp(24px, 4vw, 60px)", alignItems: "center", height: "100%", justifySelf: "center" }}
      >

        {/* '기능' 메뉴: 아래에 '기능소개' 세부 메뉴가 뜬다 */}
        <div
          style={{ position: "relative", display: "flex", justifyContent: "center", padding: "24px 0" }}
          onMouseEnter={() => openMenu("features")}
        >
          <Link
            to="/features"
            style={{
              textDecoration: "none",
              color: hoveredMenu === "features" ? "var(--color-primary)" : "var(--color-text)",
              fontWeight: 600,
              fontSize: "17px",
              whiteSpace: "nowrap",
              transition: "color 0.2s"
            }}
          >
            기능
          </Link>

          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: "3px",
              backgroundColor: hoveredMenu === "features" ? "var(--color-primary)" : "transparent",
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
              opacity: hoveredMenu === "features" ? 1 : 0,
              transform: hoveredMenu === "features" ? "translateX(-50%) translateY(0)" : "translateX(-50%) translateY(-12px)",
              transition: subMenuTransition,
              pointerEvents: hoveredMenu === "features" ? "auto" : "none",
            }}
          >
              <Link
                to="/features"
                style={{ textDecoration: "none", color: "var(--color-text)", fontSize: "16px", fontWeight: 500, transition: "color 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
              >
                  상세기능
              </Link>
          </div>
        </div>

        {/* '구독' 메뉴: 아래에 '요금제' 세부 메뉴가 뜬다 */}
        <div
          style={{ position: "relative", display: "flex", justifyContent: "center", padding: "24px 0" }}
          onMouseEnter={() => openMenu("pricing")}
        >
          <Link
            to="/pricing"
            style={{
              textDecoration: "none",
              color: hoveredMenu === "pricing" ? "var(--color-primary)" : "var(--color-text)",
              fontWeight: 600,
              fontSize: "17px",
              whiteSpace: "nowrap",
              transition: "color 0.2s"
            }}
          >
            구독
          </Link>

          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: "3px",
              backgroundColor: hoveredMenu === "pricing" ? "var(--color-primary)" : "transparent",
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
              opacity: hoveredMenu === "pricing" ? 1 : 0,
              transform: hoveredMenu === "pricing" ? "translateX(-50%) translateY(0)" : "translateX(-50%) translateY(-12px)",
              transition: subMenuTransition,
              pointerEvents: hoveredMenu === "pricing" ? "auto" : "none",
            }}
          >
              <Link
                to="/pricing"
                style={{ textDecoration: "none", color: "var(--color-text)", fontSize: "16px", fontWeight: 500, transition: "color 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
              >
                요금제
              </Link>
          </div>
        </div>

        {/* '회사소개' 메뉴*/}
        <div
          style={{ position: "relative", display: "flex", justifyContent: "center", padding: "24px 0" }}
          onMouseEnter={() => openMenu("about")}
        >
          <Link
            to="/about"
            style={{
              textDecoration: "none",
              color: hoveredMenu === "about" ? "var(--color-primary)" : "var(--color-text)",
              fontWeight: 600,
              fontSize: "17px",
              whiteSpace: "nowrap",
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

          {/* 목록 명(회사소개) 바로 아래에 뜨는 세부 메뉴. 메가 패널과 같은 방식(항상 마운트 + opacity/transform 트랜지션)으로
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
              transition: subMenuTransition,
              pointerEvents: hoveredMenu === "about" ? "auto" : "none",
            }}
          >
              <Link
                to="/about"
                style={{ textDecoration: "none", color: "var(--color-text)", fontSize: "16px", fontWeight: 500, transition: "color 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
              >
                기술소개
              </Link>
              <Link
                to="/about/location"
                style={{ textDecoration: "none", color: "var(--color-text)", fontSize: "16px", fontWeight: 500, transition: "color 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
              >
                오시는길
              </Link>
          </div>
        </div>

        {/* '문의하기' 메뉴 (구 '문의') */}
        <div
          style={{ position: "relative", display: "flex", justifyContent: "center", padding: "24px 0" }}
          onMouseEnter={() => openMenu("inquiries")}
        >
          <Link
            to="/inquiries"
            style={{
              textDecoration: "none",
              color: hoveredMenu === "inquiries" ? "var(--color-primary)" : "var(--color-text)",
              fontWeight: 600,
              fontSize: "17px",
              whiteSpace: "nowrap",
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
              transition: subMenuTransition,
              pointerEvents: hoveredMenu === "inquiries" ? "auto" : "none",
            }}
          >
              <Link
                to="/inquiries/list"
                style={{ textDecoration: "none", color: "var(--color-text)", fontSize: "16px", fontWeight: 500, transition: "color 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
              >
                문의목록
              </Link>
              <Link
                to="/inquiries"
                style={{ textDecoration: "none", color: "var(--color-text)", fontSize: "16px", fontWeight: 500, transition: "color 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
              >
                My 문의
              </Link>
          </div>
        </div>
      </nav>

      {/* 3. 우측 유저 컨트롤 영역
          모바일에서 nav(2번째 grid 열)가 display:none이 되면 grid 자동 배치상 이 요소가
          가운데(auto) 열로 당겨져 들어와서 버튼이 중앙에 떠 보인다. gridColumn을 3열로
          못박아서 nav 유무와 상관없이 항상 맨 오른쪽에 고정되게 한다. */}
      <div style={{ display: "flex", alignItems: "center", gap: 16, justifySelf: "end", minWidth: 0, gridColumn: 3 }}>
      <div className="responsive-hide-mobile" style={{ display: "flex", alignItems: "center", gap: 16 }}>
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
              {isAdmin(user) ? "관리자님" : `${user.fullName} ${roleLabel(user)}님`}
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
              width={25}
              height={25}
              style={{ filter: theme === "dark" ? "invert(1)" : "none" }}
            />
            </Link>
          </>
        )}
      </div>

      {/* 모바일 햄버거 버튼: nav와 데스크탑 컨트롤이 숨겨지는 화면에서만 보인다 */}
      <button
        type="button"
        className="responsive-hide-desktop"
        onClick={() => setMobileMenuOpen((prev) => !prev)}
        aria-label={mobileMenuOpen ? "메뉴 닫기" : "메뉴 열기"}
        aria-expanded={mobileMenuOpen}
        style={{
          background: "none",
          border: "none",
          padding: 8,
          margin: "-8px",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={{ width: 22, height: 16, position: "relative" }}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: i === 0 ? 0 : i === 1 ? 7 : 14,
                height: 2,
                borderRadius: 2,
                backgroundColor: "var(--color-text)",
                transition: "transform 0.2s ease, opacity 0.2s ease",
                transform:
                  mobileMenuOpen && i === 0
                    ? "translateY(7px) rotate(45deg)"
                    : mobileMenuOpen && i === 2
                      ? "translateY(-7px) rotate(-45deg)"
                      : "none",
                opacity: mobileMenuOpen && i === 1 ? 0 : 1,
              }}
            />
          ))}
        </div>
      </button>
      </div>

      {/* 4. 확장 메가 메뉴 패널 (좌측에 소제목, '회사소개'는 그 아래에 사진 추가 노출)
          hoveredMenu가 null이어도 언마운트하지 않고 transform만 토글해야 슬라이드 트랜지션이 재생된다.
          바깥 div는 헤더 바 바로 아래에서 시작하는 "클리핑 창"이다: 패널을 위로 올려둔 상태(-100%)에서
          내려오게 하되 overflow:hidden으로 잘라내, 패널이 헤더 바 위로 겹쳐 보이지 않게 한다.
          opacity 페이드는 쓰지 않는다 - 반투명해지는 동안 뒤 페이지 내용이 패널과 세부 메뉴에 비쳐 보였다. */}
      <div
        className="responsive-hide-mobile"
        style={{
          position: "absolute",
          top: "100%",
          left: 0,
          width: "100%",
          paddingBottom: "20px", // 패널 아래 그림자가 잘리지 않을 여유
          overflow: "hidden",
          zIndex: 50,
          pointerEvents: "none",
        }}
      >
      <div
        style={{
          backgroundColor: "var(--color-surface)",
          borderTop: "1px solid var(--color-border)",
          borderBottom: "1px solid var(--color-border)",
          boxShadow: "0 8px 16px rgba(0,0,0,0.03)",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: "16px",
          padding: "24px clamp(16px, 4vw, 200px)", // 헤더의 좌우 여백과 맞춰 소제목이 로고 라인에 정렬되도록 설정
          transform: hoveredMenu ? "translateY(0)" : "translateY(calc(-100% - 20px))",
          transition: "transform 0.5s ease",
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
          {panelContent === "features" && "기능"}
          {panelContent === "pricing" && "구독"}
          {panelContent === "about" && "소개"}
          {panelContent === "inquiries" && "문의"}
        </h3>

        {panelContent === "features" && (
          <img
            src={functionLogo}
            alt="기능 소개"
            style={{ width: "240px", height: "300px", borderRadius: "6px", objectFit: "cover" }}
          />
        )}
        {panelContent === "pricing" && (
          <img
            src={subscribeLogo}
            alt="구독 요금제"
            style={{ width: "240px", height: "300px", borderRadius: "6px", objectFit: "cover" }}
          />
        )}
        {panelContent === "about" && (
          <img
            src={companyView}
            alt="회사 전경"
            style={{ width: "240px", height: "300px", borderRadius: "6px", objectFit: "cover" }}
          />
        )}
        {panelContent === "inquiries" && (
          <img
            src={inquiriesLogo}
            alt="문의하기"
            style={{ width: "240px", height: "300px", borderRadius: "6px", objectFit: "cover" }}
          />
        )}
      </div>
      </div>

      {/* 4-1. 모바일 드롭다운 메뉴: 햄버거 버튼으로 여닫는다. 데스크탑 메가메뉴와 달리
          호버가 필요 없는 단순 세로 목록이라 조건부 렌더링으로 충분하다.
          header 안에 둬야 top:100%가 header 기준으로 잡힌다 (header 밖에 두면 뷰포트 기준이 돼서
          화면 맨 아래로 밀려나 버린다). */}
      {mobileMenuOpen && (
        <div
          className="responsive-hide-desktop"
          style={{
            position: "absolute",
            top: "100%",
            left: 0,
            width: "100%",
            backgroundColor: "var(--color-surface)",
            borderBottom: "1px solid var(--color-border)",
            boxShadow: "0 8px 16px rgba(0,0,0,0.08)",
            zIndex: 90,
            display: "flex",
            flexDirection: "column",
            padding: "8px clamp(16px, 4vw, 200px) 16px",
          }}
        >
          <Link to="/features" onClick={closeMobileMenu} style={mobileLinkStyle}>
            기능
          </Link>
          <Link to="/features" onClick={closeMobileMenu} style={mobileSubLinkStyle}>
            상세기능
          </Link>
          <Link to="/pricing" onClick={closeMobileMenu} style={mobileLinkStyle}>
            구독
          </Link>
          <Link to="/pricing" onClick={closeMobileMenu} style={mobileSubLinkStyle}>
            요금제
          </Link>
          <Link to="/about" onClick={closeMobileMenu} style={mobileLinkStyle}>
            소개
          </Link>
          <Link to="/about" onClick={closeMobileMenu} style={mobileSubLinkStyle}>
            기술소개
          </Link>
          <Link to="/about/location" onClick={closeMobileMenu} style={mobileSubLinkStyle}>
            오시는길
          </Link>
          <Link to="/inquiries" onClick={closeMobileMenu} style={mobileLinkStyle}>
            문의
          </Link>
          <Link to="/inquiries/list" onClick={closeMobileMenu} style={mobileSubLinkStyle}>
            문의목록
          </Link>
          <Link to="/inquiries" onClick={closeMobileMenu} style={mobileSubLinkStyle}>
            My 문의
          </Link>

          <div style={{ borderTop: "1px solid var(--color-border)", margin: "12px 0" }} />

          {user ? (
            <>
              {isAdmin(user) && (
                <Link to="/admin/inquiries" onClick={closeMobileMenu} style={mobileLinkStyle}>
                  문의 관리
                </Link>
              )}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 4px" }}>
                <span style={{ fontSize: "15px", color: "var(--color-text)", fontWeight: 600 }}>
                  {isAdmin(user) ? "관리자님" : `${user.fullName} ${roleLabel(user)}님`}
                </span>
                {themeToggleButton}
              </div>
              <button
                type="button"
                onClick={() => {
                  logout();
                  closeMobileMenu();
                }}
                style={{
                  backgroundColor: "var(--color-button-bg)",
                  color: "var(--color-text)",
                  border: "1px solid var(--color-border)",
                  borderRadius: "6px",
                  padding: "10px 12px",
                  fontSize: "14px",
                  fontWeight: 500,
                  cursor: "pointer",
                  marginTop: 8,
                }}
              >
                로그아웃
              </button>
            </>
          ) : (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 4px" }}>
              <Link to="/login" onClick={closeMobileMenu} style={{ ...mobileLinkStyle, padding: 0 }}>
                로그인
              </Link>
              {themeToggleButton}
            </div>
          )}
        </div>
      )}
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
