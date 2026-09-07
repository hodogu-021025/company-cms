import { Link } from "react-router-dom";
import logoIcon from "../image/logo-icon.png";
import logoWordmark from "../image/logo-wordmark.png";
import darkModeIcon from "../image/darkmode_logo.png";
import lightModeIcon from "../image/lightmode_logo.png";
import { isAdmin } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../theme/ThemeContext";

export function Header() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <header
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "20px 200px",
        borderBottom: "1px solid var(--color-border)",
        background: "var(--color-surface)",
      }}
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
      <nav style={{ display: "flex", gap: "40px", alignItems: "center" }}>
        <Link to="/about" style={{ textDecoration: "none", color: "var(--color-text)", fontWeight: 600, fontSize: "15px" }}>
          소개
        </Link>
        <Link to="/notices" style={{ textDecoration: "none", color: "var(--color-text)", fontWeight: 600, fontSize: "15px" }}>
          공지사항
        </Link>
        <Link to="/inquiries/new" style={{ textDecoration: "none", color: "var(--color-text)", fontWeight: 600, fontSize: "15px" }}>
          문의
        </Link>
      </nav>

      {/* 3. 우측 유저 컨트롤 영역 */}
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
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
            // 두 아이콘 다 검은색 선으로 그려져 있어서, 다크모드일 땐(해=lightModeIcon 표시 중)
            // 반전시켜 흰색으로 보이게 한다. 달 아이콘은 라이트모드의 밝은 배경 위에서 그대로 잘 보인다.
            style={{ filter: theme === "dark" ? "invert(1)" : "none" }}
          />
        </button>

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
          <Link
            to="/login"
            style={{
              backgroundColor: "var(--color-primary)",
              color: "var(--color-primary-text)",
              border: "none",
              borderRadius: "6px",
              padding: "6px 14px",
              fontSize: "14px",
              fontWeight: 500,
              textDecoration: "none",
            }}
          >
            로그인
          </Link>
        )}
      </div>
    </header>
  );
}
