import type { CSSProperties, MouseEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { isAdmin, isEmployee, type CurrentUser } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { LogoLoader } from "../components/LogoLoader";

const PLAN_LABELS: Record<CurrentUser["plan"], string> = { FREE: "Free", LITE: "Lite", PRO: "Pro", SUPER: "Super" };

function roleLabel(user: CurrentUser): string {
  if (isAdmin(user)) return "관리자";
  if (isEmployee(user)) return "직원";
  return "회원";
}

const cardStyle: CSSProperties = {
  padding: "24px",
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 12,
};

const linkCardStyle: CSSProperties = {
  ...cardStyle,
  display: "block",
  padding: "18px 20px",
  textDecoration: "none",
  color: "inherit",
  transition: "border-color 0.2s, box-shadow 0.2s",
};

function hoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-primary)";
  e.currentTarget.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.06)";
}
function unhoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-border)";
  e.currentTarget.style.boxShadow = "none";
}

// 계정 정보와 내 활동으로 가는 바로가기를 모아 둔 마이페이지. 라우트가 RequireAuth 로 감싸져 있어
// 여기 도달했을 때는 user 가 있지만, 로그인 복원 직후의 짧은 순간을 위해 null 도 처리한다.
export function MyPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/");
  }

  const rows: [string, string][] = user
    ? [
        ["이름", user.fullName],
        ["아이디", user.username],
        ["이메일", user.email],
        ["연락처", user.phoneNumber ?? "-"],
        ["구분", roleLabel(user)],
        ["요금제", `${PLAN_LABELS[user.plan]}${user.subscribed ? ` (${user.billingCycle === "YEARLY" ? "연간" : "월간"} 구독 중)` : ""}`],
      ]
    : [];

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "40px 24px" }}>
        <div style={{ marginBottom: 24 }}>
          {/* 제목과 로그아웃 버튼을 같은 줄에 두고 세로 중앙을 맞춘다. 설명 문구는 그 아래 줄. */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 4 }}>
            <h1 style={{ margin: 0 }}>마이페이지</h1>
          {user && (
            // 제목 줄 맨 오른쪽의 로그아웃. 속은 비우고 테두리·글자만 붉게, hover 시 연하게 채워진다.
            <button
              type="button"
              onClick={handleLogout}
              style={{
                flexShrink: 0,
                marginTop: 12,
                padding: "8px 16px",
                fontSize: 14,
                fontWeight: 600,
                borderRadius: 8,
                border: "1px solid var(--color-danger)",
                backgroundColor: "transparent",
                color: "var(--color-danger)",
                cursor: "pointer",
                transition: "background-color 0.2s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(220, 38, 38, 0.08)")}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
            >
              로그아웃
            </button>
          )}
          </div>
          <p style={{ margin: 0, fontSize: 14, color: "var(--color-text-muted)" }}>계정 정보와 내 활동을 한곳에서 확인할 수 있습니다.</p>
        </div>

        {!user && <LogoLoader />}

        {user && (
          <>
            <section style={{ ...cardStyle, marginBottom: 16 }}>
              <h2 style={{ margin: "0 0 16px", fontSize: 16 }}>계정 정보</h2>
              <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "96px 1fr", rowGap: 12, columnGap: 16, fontSize: 14 }}>
                {rows.map(([label, value]) => (
                  <div key={label} style={{ display: "contents" }}>
                    <dt style={{ color: "var(--color-text-muted)" }}>{label}</dt>
                    <dd style={{ margin: 0, wordBreak: "break-all" }}>{value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
              <Link to="/board/my" style={linkCardStyle} onMouseEnter={hoverCard} onMouseLeave={unhoverCard}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>내 글</div>
                <div style={{ fontSize: 13, color: "var(--color-text-muted)" }}>작성한 글과 임시저장 글</div>
              </Link>
              <Link to="/inquiries" style={linkCardStyle} onMouseEnter={hoverCard} onMouseLeave={unhoverCard}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>My 문의</div>
                <div style={{ fontSize: 13, color: "var(--color-text-muted)" }}>내가 남긴 문의와 답변 현황</div>
              </Link>
              <Link to="/pricing" style={linkCardStyle} onMouseEnter={hoverCard} onMouseLeave={unhoverCard}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>요금제</div>
                <div style={{ fontSize: 13, color: "var(--color-text-muted)" }}>구독 변경 및 플랜 비교</div>
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
