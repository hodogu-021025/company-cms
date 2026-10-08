import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import companyLogo from "../image/company_logo.webp";
import { AdminMenu } from "./AdminMenu";
import { IntranetAlertsBell } from "./intranet/IntranetAlertsBell";
import { LogoLoader } from "./LogoLoader";
import { INTRANET_MENUS, NAV_MENUS, adminMenusFor, adminPath, isIntranetPath, type NavMenu, type NavSubLink } from "../data/navMenus";
import companyName from "../image/company_name.webp";
import intranetTitle from "../image/intranet_title.webp";
import darkModeIcon from "../image/darkmode_logo.webp";
import lightModeIcon from "../image/lightmode_logo.webp";
import loginLogo from "../image/login_logo.webp";
import { isAdmin, isEmployee, isManager, isMember } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../theme/ThemeContext";

// 로그인 상태와 권한에 따른 등급 표시. 비회원(비로그인)은 이 함수를 안 거치고 별도로 처리한다.
function roleLabel(user: Parameters<typeof isAdmin>[0]): string {
  if (isAdmin(user)) return "관리자";
  if (isManager(user)) return "팀장";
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


const subLinkStyle: CSSProperties = {
  textDecoration: "none",
  color: "var(--color-text)",
  fontSize: "16px",
  fontWeight: 500,
  transition: "color 0.2s",
};

// 인트라넷 헤더의 작은 드롭다운 카드 안 링크
const intranetSubLinkStyle: CSSProperties = {
  display: "block",
  padding: "9px 14px",
  borderRadius: 6,
  textDecoration: "none",
  color: "var(--color-text)",
  fontSize: "15px",
  fontWeight: 500,
  whiteSpace: "nowrap",
  transition: "color 0.15s, background-color 0.15s",
};
// "인트라넷 접속"을 누르고 실제 이동까지 화면을 흐리게 덮어 두는 시간
const INTRANET_CONNECT_MS = 1000;

// 세부 메뉴 띠의 파란 밑줄이 마지막으로 있던 자리. 페이지마다 헤더를 새로 그리므로(각 페이지가 <Header /> 를 둔다)
// 모듈에 기억해 두었다가, 같은 메뉴 안에서 옮겨 가면 이전 자리에서 새 자리로 미끄러지게 한다
let lastSubnavMark: { menu: string; left: number; width: number } | null = null;

// 선택 중인 메뉴의 세부 메뉴 띠: 헤더 아래에 늘 펼쳐 두고, 지금 보는 항목 아래에 파란 밑줄 막대 하나를 둔다.
// 다른 항목으로 옮기면 막대가 그 항목으로 미끄러져 가고 글자색도 함께 바뀐다.
// 화면이 좁아 넘치면 옆으로 밀어 본다 (안쪽 줄을 margin auto 로 가운데 두어 넘칠 때 왼쪽이 잘리지 않는다).
// 헤더에 마우스를 올려 여는 드롭다운은 이 띠 위로 뜬다. data-subnav 는 왼쪽 카드 묶음이 본문 위치를 잴 때 이 띠를 건너뛰게 한다
function SubnavBar({ menu, links, currentTo }: { menu: NavMenu; links: NavSubLink[]; currentTo: string | null }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const mark = markRef.current;
    if (!row || !mark) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const place = (animate: boolean) => {
      const link = row.querySelector<HTMLElement>('[aria-current="page"]');
      if (!link) {
        mark.style.opacity = "0";
        lastSubnavMark = null;
        return;
      }
      const left = link.offsetLeft;
      const width = link.offsetWidth;
      mark.style.transition = animate && !reduceMotion ? "transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), width 0.35s cubic-bezier(0.22, 1, 0.36, 1)" : "none";
      mark.style.opacity = "1";
      mark.style.width = `${width}px`;
      mark.style.transform = `translateX(${left}px)`;
      mark.dataset.to = currentTo ?? "";
      lastSubnavMark = { menu: menu.key, left, width };
    };
    const prev = lastSubnavMark;
    // 개발 모드(StrictMode)는 효과를 한 번 더 돌린다. 같은 막대가 이미 이 항목으로 가는 중이면 건드리지 않는다
    // (다시 놓으면 막 시작한 미끄러짐이 끊기고 새 자리로 뛰어 버린다)
    if (mark.dataset.to !== (currentTo ?? "")) {
      if (prev && prev.menu === menu.key) {
        // 이전 자리에 먼저 두고 레이아웃을 한 번 확정한 뒤 새 자리로 옮겨야 트랜지션이 재생된다
        mark.style.transition = "none";
        mark.style.opacity = "1";
        mark.style.width = `${prev.width}px`;
        mark.style.transform = `translateX(${prev.left}px)`;
        void mark.offsetWidth;
        place(true);
      } else {
        place(false);
      }
    }
    const onResize = () => place(false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [menu.key, currentTo]);

  return (
    <nav
      aria-label={`${menu.label} 세부 메뉴`}
      data-subnav=""
      style={{ display: "flex", overflowX: "auto", padding: "0 clamp(16px, 4vw, 200px)", backgroundColor: "var(--color-surface)", borderBottom: "1px solid var(--color-border)" }}
    >
      <div ref={rowRef} style={{ position: "relative", display: "flex", gap: 4, margin: "0 auto" }}>
        {links.map((sub) => {
          const here = currentTo === sub.to;
          return (
            <Link
              key={`${sub.to}-${sub.label}`}
              to={sub.to}
              aria-current={here ? "page" : undefined}
              style={{
                padding: "12px 16px",
                fontSize: 14,
                fontWeight: here ? 700 : 500,
                color: here ? "var(--color-primary)" : "var(--color-text-muted)",
                textDecoration: "none",
                whiteSpace: "nowrap",
                transition: "color 0.25s ease",
              }}
            >
              {sub.label}
            </Link>
          );
        })}
        <span
          ref={markRef}
          aria-hidden="true"
          style={{ position: "absolute", left: 0, bottom: 0, height: 2, width: 0, borderRadius: 2, backgroundColor: "var(--color-primary)", opacity: 0, pointerEvents: "none" }}
        />
      </div>
    </nav>
  );
}

// 지금 주소가 그 메뉴 주소이거나 그 아래 주소인지 (/board 는 /board/12 도 포함, /boards 는 아님).
// 메뉴 주소에 ?값이 붙어 있으면(팀 공지의 ?scope=team) 지금 주소에도 같은 값이 있어야 한다
function isUnder(pathname: string, search: URLSearchParams, to: string) {
  const [path, query] = to.split("?");
  if (!(pathname === path || pathname.startsWith(`${path}/`))) return false;
  return [...new URLSearchParams(query).entries()].every(([name, value]) => search.get(name) === value);
}

export function Header() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  // 인트라넷(/intranet, /board) 안에서는 공개 메뉴 대신 공지·게시판·일정·근태·결재를 그린다
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const intranet = isIntranetPath(pathname);
  // 역할이 붙은 상단 메뉴(예: 인트라넷의 채용)는 그 역할이 있는 사용자에게만 보인다
  const menus = (intranet ? INTRANET_MENUS : NAV_MENUS).filter((menu) => !menu.roles || menu.roles.some((r) => user?.roles.includes(r)));
  // 역할이 붙은 하위 링크(예: 휴가 승인)는 그 역할이 있는 사용자에게만 보인다
  const visibleSubLinks = (menu: NavMenu) => menu.subLinks.filter((sub) => !sub.roles || sub.roles.some((r) => user?.roles.includes(r)));
  // 선택 중인 메뉴 (인트라넷에서만): 메뉴·세부 메뉴 주소 중 지금 주소와 가장 길게 맞는 것 (팀 근태에서는 근태 메뉴의 '팀 근태')
  // (공지에서 ?scope=team 이면 '전체 공지'보다 길게 맞는 '팀 공지'). 공개 헤더는 선택 표시·세부 메뉴 띠 없이 그대로 둔다
  let current: { menu: string; to: string } | null = null;
  const searchParams = new URLSearchParams(search);
  for (const menu of intranet ? menus : []) {
    for (const to of [menu.to, ...visibleSubLinks(menu).map((sub) => sub.to)]) {
      if (isUnder(pathname, searchParams, to) && (!current || to.length > current.to.length)) current = { menu: menu.key, to };
    }
  }
  // 선택 중인 메뉴의 세부 메뉴. 둘 이상이면 헤더 아래 띠로 늘 펼쳐 둔다
  const currentMenu = menus.find((menu) => menu.key === current?.menu);
  const currentSubLinks = currentMenu ? visibleSubLinks(currentMenu) : [];
  // 인트라넷 종료: 확인을 받은 뒤 회사 홈페이지로 돌아간다
  function exitIntranet() {
    if (window.confirm("인트라넷을 종료하시겠습니까?")) navigate("/");
  }
  // 인트라넷 접속(공개 사이트에서 직원·관리자에게만): 화면 전체를 흐리게 덮고 로고 로딩을 1초 보여준 뒤 이동한다
  const [connecting, setConnecting] = useState(false);
  const connectTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (connectTimerRef.current !== null) window.clearTimeout(connectTimerRef.current);
  }, []);
  function connectIntranet() {
    if (connecting) return;
    setConnecting(true);
    connectTimerRef.current = window.setTimeout(() => {
      setConnecting(false);
      navigate("/intranet");
    }, INTRANET_CONNECT_MS);
  }

  // 현재 마우스가 올라간 메뉴. 인트라넷은 그 메뉴 바로 아래에 세부 링크 드롭다운이, 공개 헤더는 하단 통합 패널이 열린다
  const [hoveredMenu, setHoveredMenu] = useState<string | null>(null);

  // (공개 헤더) 패널에 표시할 메뉴. hoveredMenu가 null이 돼도(마우스가 빠져나가도) 바로 비우지 않고
  // 마지막 내용을 유지해서, 닫히는 슬라이드 애니메이션 동안 내용이 먼저 사라지지 않게 한다.
  const [panelContent, setPanelContent] = useState<string | null>(null);
  const activePanel = menus.find((menu) => menu.key === panelContent);
  function openMenu(menu: string) {
    setHoveredMenu(menu);
    setPanelContent(menu);
  }
  // (공개 헤더) 세부 메뉴(기능소개/요금제/...)는 메가 패널이 거의 다 내려온 뒤에 나타나야 페이지 내용 위에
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
        // 인트라넷 헤더는 항목이 많아(INTRANET 표시·종료 버튼·메뉴 6개·이름) 태블릿 폭에서 서로 겹친다.
        // responsive.css 가 이 클래스를 보고 1100px 아래에서는 햄버거 메뉴로 바꾼다.
        // 공개 헤더도 직원·관리자로 로그인하면 "인트라넷 접속"·관리 메뉴·이름이 더해져 1000px 아래에서 겹치므로 같은 식으로 바꾼다
        className={intranet ? "header-intranet" : isEmployee(user) || isAdmin(user) ? "header-staff" : undefined}
        style={{
        display: "grid",
        // 좌측 로고와 우측 유저 컨트롤의 너비가 서로 달라도(특히 로그인 여부에 따라 오른쪽 폭이 변함)
        // 가운데 nav가 항상 화면 정중앙에 오도록 3열 그리드로 배치한다. justify-content: space-between이면
        // 가운데 항목이 두 옆 요소의 너비 차이만큼 한쪽으로 쏠려 보였다.
        gridTemplateColumns: "1fr auto 1fr",
        alignItems: "center",
        padding: "0px clamp(16px, 4vw, 200px)",
        backgroundColor: "var(--color-surface)",
        borderBottom: hoveredMenu && !intranet ? "none" : "1px solid var(--color-border)",
        position: "relative",
        zIndex: 100,
      }}
      onMouseLeave={() => setHoveredMenu(null)}
    >
      {/* 1. 좌측 로고 영역 */}
      {/* 인트라넷에서는 로고가 인트라넷 메인으로 가고, 회사명 옆에 INTRANET 표시와 종료 버튼을 붙인다.
          버튼은 링크 안에 넣을 수 없어(중첩 인터랙티브 요소) 바깥 div 로 나란히 둔다. */}
      <div style={{ display: "flex", alignItems: "center", gap: "10px", justifySelf: "start", minWidth: 0 }}>
      <Link to={intranet ? "/intranet" : "/"} style={{ display: "flex", alignItems: "center", gap: "8px", textDecoration: "none", minWidth: 0 }}>
        <img src={companyLogo} alt="" height={40} style={{ filter: theme === "dark" ? "invert(1)" : "none" }} />
        <img
          src={companyName}
          alt="Company"
          height={20}
          style={{ marginBottom: "1px", filter: theme === "dark" ? "invert(1)" : "none" }}
        />
        {intranet && (
          <img
            src={intranetTitle}
            alt="INTRANET"
            height={16}
            style={{ marginLeft: "5px", marginTop: "5px", filter: theme === "dark" ? "invert(1)" : "none" }}
          />
        )}
      </Link>
      {!intranet && isEmployee(user) && (
        <button
          type="button"
          onClick={connectIntranet}
          disabled={connecting}
          className="intranet-enter"
          style={{
            padding: "4px 10px",
            fontSize: 12,
            fontWeight: 600,
            borderRadius: 6,
            border: "1px solid var(--color-primary)",
            backgroundColor: "transparent",
            color: "var(--color-primary)",
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          인트라넷 접속
        </button>
      )}
      {connecting && (
        <div className="intranet-connecting">
          <LogoLoader size={72} label="인트라넷 접속 중" style={{ padding: 0 }} />
        </div>
      )}
      {intranet && (
        <button
          type="button"
          onClick={exitIntranet}
          className="intranet-exit"
          style={{
            padding: "4px 10px",
            fontSize: 12,
            fontWeight: 600,
            borderRadius: 6,
            border: "1px solid var(--color-danger)",
            backgroundColor: "transparent",
            color: "var(--color-danger)",
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          인트라넷 종료
        </button>
      )}
      </div>

      {/* 2. 중앙 네비게이션 바 (GNB) - 호버로 여닫는 드롭다운이라 터치 기기에서는 못 써서 모바일에서 숨긴다 */}
      <nav
        className="responsive-hide-mobile"
        style={{ display: "flex", gap: "clamp(24px, 4vw, 60px)", alignItems: "center", height: "100%", justifySelf: "center" }}
      >

        {menus.map((menu) => {
          const active = hoveredMenu === menu.key;
          // 선택 중인 메뉴는 파란 글자로, 다른 메뉴에 마우스를 올리지 않은 동안에는 밑줄도 켠다
          const selected = current?.menu === menu.key;
          const underline = active || (selected && !hoveredMenu);
          return (
            <div
              key={menu.key}
              style={{ position: "relative", display: "flex", justifyContent: "center", padding: "24px 0" }}
              onMouseEnter={() => openMenu(menu.key)}
            >
              <Link
                to={menu.to}
                aria-current={selected ? "page" : undefined}
                style={{
                  textDecoration: "none",
                  color: active || selected ? "var(--color-primary)" : "var(--color-text)",
                  fontWeight: 600,
                  fontSize: "17px",
                  whiteSpace: "nowrap",
                  transition: "color 0.2s",
                }}
              >
                {menu.label}
              </Link>

              {/* 활성 메뉴 표시용 밑줄. 색만 켜고 끄지 않고 가운데에서 양옆으로 자라게 한다
                  (움직임 줄이기 설정에서는 index.css 의 .nav-underline 이 바로 나타나게 한다) */}
              <div
                className="nav-underline"
                style={{
                  position: "absolute",
                  bottom: 0,
                  left: 0,
                  right: 0,
                  height: "3px",
                  backgroundColor: "var(--color-primary)",
                  transformOrigin: "center",
                  transform: underline ? "scaleX(1)" : "scaleX(0)",
                  opacity: underline ? 1 : 0,
                  transition: "transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease",
                }}
              />

              {/* 메뉴 이름 바로 아래에 뜨는 세부 링크 드롭다운 (작은 카드). 항상 마운트해 두고 opacity/transform만
                  토글해야 트랜지션이 재생된다. 바깥 칸의 위쪽 여백은 메뉴 이름에서 카드로 마우스를 옮기는 다리다 */}
              {/* 메뉴 이름 바로 아래에 뜨는 세부 메뉴. 항상 마운트해 두고 opacity/transform만 토글해야
                  트랜지션이 재생된다 - 조건부 렌더링이면 트랜지션 없이 바로 나타나 버린다. */}
              {intranet ? (
                <div
                  style={{
                    position: "absolute",
                    top: "100%",
                    left: "50%",
                    paddingTop: 6,
                    zIndex: 51,
                    opacity: active ? 1 : 0,
                    transform: active ? "translateX(-50%) translateY(0)" : "translateX(-50%) translateY(-6px)",
                    transition: "opacity 0.18s ease, transform 0.18s ease",
                    pointerEvents: active ? "auto" : "none",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 2,
                      minWidth: 140,
                      padding: 6,
                      borderRadius: 10,
                      border: "1px solid var(--color-border)",
                      backgroundColor: "var(--color-surface)",
                      boxShadow: "0 10px 28px rgba(15, 23, 42, 0.12)",
                    }}
                  >
                    {visibleSubLinks(menu).map((sub) => {
                      // 지금 보고 있는 세부 메뉴는 파랗게 둔다
                      const here = selected && current?.to === sub.to;
                      const rest = here ? "var(--color-primary)" : "var(--color-text)";
                      return (
                        <Link
                          key={`${sub.to}-${sub.label}`}
                          to={sub.to}
                          aria-current={here ? "page" : undefined}
                          onClick={() => setHoveredMenu(null)}
                          style={{ ...intranetSubLinkStyle, color: rest, fontWeight: here ? 700 : intranetSubLinkStyle.fontWeight }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.color = "var(--color-primary)";
                            e.currentTarget.style.backgroundColor = "var(--color-button-bg)";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.color = rest;
                            e.currentTarget.style.backgroundColor = "transparent";
                          }}
                        >
                          {sub.label}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ) : (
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
                    opacity: active ? 1 : 0,
                    transform: active ? "translateX(-50%) translateY(0)" : "translateX(-50%) translateY(-12px)",
                    transition: subMenuTransition,
                    pointerEvents: active ? "auto" : "none",
                  }}
                >
                  {visibleSubLinks(menu).map((sub) => (
                    <Link
                      key={`${sub.to}-${sub.label}`}
                      to={sub.to}
                      style={subLinkStyle}
                      onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-primary)")}
                      onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text)")}
                    >
                      {sub.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* 3. 우측 유저 컨트롤 영역
          모바일에서 nav(2번째 grid 열)가 display:none이 되면 grid 자동 배치상 이 요소가
          가운데(auto) 열로 당겨져 들어와서 버튼이 중앙에 떠 보인다. gridColumn을 3열로
          못박아서 nav 유무와 상관없이 항상 맨 오른쪽에 고정되게 한다. */}
      <div style={{ display: "flex", alignItems: "center", gap: 16, justifySelf: "end", minWidth: 0, gridColumn: 3 }}>
      {/* 인트라넷 알림 종: 왼쪽 카드 묶음이 숨겨지는 좁은 화면에서만 보인다 (컴포넌트가 스스로 판단한다) */}
      <IntranetAlertsBell />
      <div className="responsive-hide-mobile" style={{ display: "flex", alignItems: "center", gap: 16 }}>
        {user ? (
          <>
            {/* "관리 ▾" 드롭다운: 관리자는 전부, 직원은 문의 관리만 */}
            {adminMenusFor(user.roles).length > 0 && <AdminMenu />}
            <span style={{ fontSize: "14px", color: "var(--color-text)", fontWeight: 600, whiteSpace: "nowrap" }}>
              {`${user.fullName} ${roleLabel(user)}님`}
            </span>
            {themeToggleButton}
            {/* 로그인 후에는 사용자 아이콘이 마이페이지로 간다. 로그아웃은 마이페이지 안에서 한다. */}
            <Link
              to={intranet ? "/intranet/mypage" : "/mypage"}
              aria-label="마이페이지"
              title="마이페이지"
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

      {/* 4. (공개 헤더) 확장 메가 메뉴 패널 (좌측에 소제목, '회사소개'는 그 아래에 사진 추가 노출)
          hoveredMenu가 null이어도 언마운트하지 않고 transform만 토글해야 슬라이드 트랜지션이 재생된다.
          바깥 div는 헤더 바 바로 아래에서 시작하는 "클리핑 창"이다: 패널을 위로 올려둔 상태(-100%)에서
          내려오게 하되 overflow:hidden으로 잘라내, 패널이 헤더 바 위로 겹쳐 보이지 않게 한다.
          opacity 페이드는 쓰지 않는다 - 반투명해지는 동안 뒤 페이지 내용이 패널과 세부 메뉴에 비쳐 보였다. */}
      {!intranet && (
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
            // 인트라넷은 그림이 없어 패널이 낮아지므로, 메뉴 아래 세부 링크(최대 3줄)가 패널 밖으로 삐져나오지 않게 높이를 확보한다
            minHeight: intranet ? "184px" : undefined,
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
            {activePanel?.panelTitle}
          </h3>

          {/* 인트라넷에서는 그림 없이 제목만 둔다 */}
          {activePanel && !intranet && (
            <img
              src={activePanel.panelImage}
              alt={activePanel.panelAlt}
              style={{ width: "240px", height: "300px", borderRadius: "6px", objectFit: "cover" }}
            />
          )}
        </div>
        </div>
      )}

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
          {menus.map((menu) => (
            <Fragment key={menu.key}>
              <Link
                to={menu.to}
                onClick={closeMobileMenu}
                aria-current={current?.menu === menu.key ? "page" : undefined}
                style={current?.menu === menu.key ? { ...mobileLinkStyle, color: "var(--color-primary)" } : mobileLinkStyle}
              >
                {menu.label}
              </Link>
              {visibleSubLinks(menu).map((sub) => (
                <Link
                  key={`${sub.to}-${sub.label}`}
                  to={sub.to}
                  onClick={closeMobileMenu}
                  style={current?.menu === menu.key && current.to === sub.to ? { ...mobileSubLinkStyle, color: "var(--color-primary)", fontWeight: 700 } : mobileSubLinkStyle}
                >
                  {sub.label}
                </Link>
              ))}
            </Fragment>
          ))}

          <div style={{ borderTop: "1px solid var(--color-border)", margin: "12px 0" }} />

          {user ? (
            <>
              {adminMenusFor(user.roles).map((item) => (
                  <Link key={item.to} to={adminPath(item.to, intranet)} onClick={closeMobileMenu} style={mobileLinkStyle}>
                    {item.label}
                  </Link>
                ))}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 4px" }}>
                <span style={{ fontSize: "15px", color: "var(--color-text)", fontWeight: 600 }}>
                  {`${user.fullName} ${roleLabel(user)}님`}
                </span>
                {themeToggleButton}
              </div>
              <Link to={intranet ? "/intranet/mypage" : "/mypage"} onClick={closeMobileMenu} style={mobileLinkStyle}>
                마이페이지
              </Link>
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

      {/* 선택 중인 메뉴의 세부 메뉴 띠 (세부 메뉴가 둘 이상일 때) */}
      {currentMenu && currentSubLinks.length > 1 && <SubnavBar menu={currentMenu} links={currentSubLinks} currentTo={current?.to ?? null} />}


      {/* 5. (공개 헤더) 패널이 열려있는 동안 아래쪽 페이지 내용을 흐리게 처리하는 배경 오버레이.
          header 바깥의 형제 요소라서 header(z-index:100)와 패널(z-index:50)은 그 위에 또렷하게 남고,
          그보다 z-index가 낮은 페이지 본문만 블러 처리된다. 클릭/호버는 그대로 통과시켜야
          header의 mouseleave로 닫히는 기존 동작이 안 깨진다. */}
      {!intranet && (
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
      )}
    </>
  );
}
