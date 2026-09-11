import type { CSSProperties } from "react";
import { Link, useLocation } from "react-router-dom";
import { COMPANY, COMPANY_FULL_ADDRESS } from "../data/company";
import { NAV_MENUS, isIntranetPath } from "../data/navMenus";
import companyLogo from "../image/company_logo.webp";

// 모든 페이지 맨 아래에 붙는 공통 푸터. 메뉴 열은 헤더와 같은 NAV_MENUS 에서 만들어 두 곳이 어긋나지 않는다.
// 회사 정보는 data/company.ts 하나를 오시는 길 페이지와 공유한다.
export function Footer() {
  const year = new Date().getFullYear();
  const { pathname } = useLocation();
  // 인트라넷 화면에는 공개 사이트 안내(메뉴·데모 문구)가 어울리지 않으므로 푸터를 그리지 않는다
  if (isIntranetPath(pathname)) return null;
  return (
    <footer className="site-footer">
      <div style={container}>
        {/* 1행: 왼쪽 브랜드, 오른쪽 메뉴 링크(가로 나열) */}
        <div className="site-footer-row site-footer-top">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Link to="/" style={{ display: "inline-flex", alignItems: "center", gap: 10, color: "inherit", textDecoration: "none" }}>
              <img src={companyLogo} alt="" width={28} height={28} style={{ display: "block" }} />
              <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: 1, color: "var(--color-text)" }}>{COMPANY.name}</span>
            </Link>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>{COMPANY.tagline}</p>
          </div>
          <nav aria-label="푸터 메뉴" className="site-footer-links">
            {NAV_MENUS.flatMap((menu) => menu.subLinks).map((sub) => (
              <Link key={`${sub.to}-${sub.label}`} to={sub.to} className="site-footer-link">
                {sub.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* 2행: 내 정보를 세로로 한 줄씩 */}
        <div className="site-footer-contact">
          <span style={{ color: "var(--color-text)", fontWeight: 600 }}>{COMPANY.owner}</span>
          <Link to="/about/location" className="site-footer-link">
            {COMPANY_FULL_ADDRESS}
          </Link>
          <a href={`tel:${COMPANY.phone.replace(/-/g, "")}`} className="site-footer-link">
            {COMPANY.phone}
          </a>
          <a href={`mailto:${COMPANY.email}`} className="site-footer-link">
            {COMPANY.email}
          </a>
          <span style={{ color: "var(--color-text-muted)" }}>{COMPANY.hours}</span>
        </div>

        <div className="site-footer-bottom">
          <span>© {year} {COMPANY.name}. All rights reserved.</span>
          <span style={{ color: "var(--color-text-muted)" }}>이 사이트는 포트폴리오용 데모입니다. 실제 서비스가 아닙니다.</span>
        </div>
      </div>
    </footer>
  );
}

const container: CSSProperties = { maxWidth: 1080, margin: "0 auto", padding: "0 24px" };
