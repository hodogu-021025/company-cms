import { useState, type CSSProperties, type FormEvent, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import { isAdmin, isEmployee, type CurrentUser } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { LogoLoader } from "../components/LogoLoader";
import { PasswordInput } from "../components/PasswordInput";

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

const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "9px 12px",
  fontSize: 14,
  borderRadius: 8,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-bg)",
  color: "var(--color-text)",
};

const primaryButtonStyle: CSSProperties = {
  padding: "8px 16px",
  fontSize: 14,
  fontWeight: 600,
  borderRadius: 8,
  border: "none",
  backgroundColor: "var(--color-primary)",
  color: "var(--color-primary-text)",
  cursor: "pointer",
};

const secondaryButtonStyle: CSSProperties = {
  ...primaryButtonStyle,
  backgroundColor: "transparent",
  color: "var(--color-text)",
  border: "1px solid var(--color-border)",
};

function hoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-primary)";
  e.currentTarget.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.06)";
}
function unhoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-border)";
  e.currentTarget.style.boxShadow = "none";
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

// 계정 정보 카드: 보기 모드와 수정 모드(이름·이메일·연락처)를 오간다. 저장하면 refreshUser 로 헤더 이름까지 갱신된다.
function ProfileCard({ user, onSaved }: { user: CurrentUser; onSaved: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ fullName: user.fullName, email: user.email, phoneNumber: user.phoneNumber ?? "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function startEditing() {
    setForm({ fullName: user.fullName, email: user.email, phoneNumber: user.phoneNumber ?? "" });
    setError(null);
    setSaved(false);
    setEditing(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiJson<void>("/users/me", { method: "PUT", body: JSON.stringify(form) });
      await onSaved();
      setEditing(false);
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err, "정보를 저장하지 못했습니다."));
    } finally {
      setSaving(false);
    }
  }

  const rows: [string, string][] = [
    ["이름", user.fullName],
    ["아이디", user.username],
    ["이메일", user.email],
    ["연락처", user.phoneNumber ?? "-"],
    ["구분", roleLabel(user)],
    ["요금제", `${PLAN_LABELS[user.plan]}${user.subscribed ? ` (${user.billingCycle === "YEARLY" ? "연간" : "월간"} 구독 중)` : ""}`],
  ];

  return (
    <section style={{ ...cardStyle, marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>계정 정보</h2>
        {!editing && (
          <button type="button" onClick={startEditing} style={secondaryButtonStyle}>
            정보 수정
          </button>
        )}
      </div>

      {!editing ? (
        <>
          <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "96px 1fr", rowGap: 12, columnGap: 16, fontSize: 14 }}>
            {rows.map(([label, value]) => (
              <div key={label} style={{ display: "contents" }}>
                <dt style={{ color: "var(--color-text-muted)" }}>{label}</dt>
                <dd style={{ margin: 0, wordBreak: "break-all" }}>{value}</dd>
              </div>
            ))}
          </dl>
          {saved && <p style={{ margin: "14px 0 0", fontSize: 13, color: "var(--color-primary)" }}>저장되었습니다.</p>}
        </>
      ) : (
        <form onSubmit={submit} style={{ display: "grid", gridTemplateColumns: "96px 1fr", rowGap: 12, columnGap: 16, alignItems: "center", fontSize: 14 }}>
          <label htmlFor="profile-fullName" style={{ color: "var(--color-text-muted)" }}>이름</label>
          <input id="profile-fullName" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required maxLength={50} style={inputStyle} />

          <span style={{ color: "var(--color-text-muted)" }}>아이디</span>
          <span style={{ color: "var(--color-text-muted)" }}>{user.username} (변경 불가)</span>

          <label htmlFor="profile-email" style={{ color: "var(--color-text-muted)" }}>이메일</label>
          <input id="profile-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required maxLength={100} style={inputStyle} />

          <label htmlFor="profile-phone" style={{ color: "var(--color-text-muted)" }}>연락처</label>
          <input id="profile-phone" type="tel" value={form.phoneNumber} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} required maxLength={20} placeholder="010-0000-0000" style={inputStyle} />

          {error && <p style={{ gridColumn: "1 / -1", margin: 0, fontSize: 13, color: "var(--color-danger)" }}>{error}</p>}

          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
            <button type="button" onClick={() => setEditing(false)} disabled={saving} style={secondaryButtonStyle}>
              취소
            </button>
            <button type="submit" disabled={saving} style={{ ...primaryButtonStyle, opacity: saving ? 0.7 : 1 }}>
              {saving ? "저장 중..." : "저장"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

// 비밀번호 변경. 성공하면 서버가 리프레시 쿠키를 지우므로 로그아웃 처리 후 로그인 화면으로 보낸다.
function PasswordCard({ onChanged }: { onChanged: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      setError("새 비밀번호는 8자 이상이어야 합니다.");
      return;
    }
    if (newPassword !== confirm) {
      setError("새 비밀번호가 서로 다릅니다.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await apiJson<void>("/users/me/password", { method: "PUT", body: JSON.stringify({ currentPassword, newPassword }) });
      await onChanged();
    } catch (err) {
      setError(errorMessage(err, "비밀번호를 변경하지 못했습니다."));
      setSubmitting(false);
    }
  }

  return (
    <section style={{ ...cardStyle, marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 16 }}>비밀번호 변경</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--color-text-muted)" }}>변경하면 모든 기기에서 로그아웃되고 다시 로그인해야 합니다.</p>
        </div>
        {!open && (
          <button type="button" onClick={() => setOpen(true)} style={{ ...secondaryButtonStyle, flexShrink: 0 }}>
            변경
          </button>
        )}
      </div>

      {open && (
        <form onSubmit={submit} style={{ display: "grid", gridTemplateColumns: "110px 1fr", rowGap: 12, columnGap: 16, alignItems: "center", fontSize: 14, marginTop: 16 }}>
          <label htmlFor="pw-current" style={{ color: "var(--color-text-muted)" }}>현재 비밀번호</label>
          <PasswordInput id="pw-current" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required autoComplete="current-password" style={inputStyle} />

          <label htmlFor="pw-new" style={{ color: "var(--color-text-muted)" }}>새 비밀번호</label>
          <PasswordInput id="pw-new" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} autoComplete="new-password" style={inputStyle} />

          <label htmlFor="pw-confirm" style={{ color: "var(--color-text-muted)" }}>새 비밀번호 확인</label>
          <PasswordInput id="pw-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} autoComplete="new-password" style={inputStyle} />

          {error && <p style={{ gridColumn: "1 / -1", margin: 0, fontSize: 13, color: "var(--color-danger)" }}>{error}</p>}

          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
            <button type="button" onClick={() => setOpen(false)} disabled={submitting} style={secondaryButtonStyle}>
              취소
            </button>
            <button type="submit" disabled={submitting} style={{ ...primaryButtonStyle, opacity: submitting ? 0.7 : 1 }}>
              {submitting ? "변경 중..." : "비밀번호 변경"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

// 계정 정보와 내 활동으로 가는 바로가기를 모아 둔 마이페이지. 라우트가 RequireAuth 로 감싸져 있어
// 여기 도달했을 때는 user 가 있지만, 로그인 복원 직후의 짧은 순간을 위해 null 도 처리한다.
export function MyPage() {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/");
  }

  async function handlePasswordChanged() {
    // 서버가 리프레시 쿠키를 이미 지웠으므로 클라이언트 상태만 정리하고 로그인으로 보낸다.
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "40px 24px" }}>
        <div style={{ marginBottom: 24 }}>
          {/* 제목과 로그아웃 버튼을 같은 줄에 두고 세로 중앙을 맞춘다. 설명 문구는 그 아래 줄. */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 4 }}>
            <h1 style={{ margin: 0 }}>마이페이지</h1>
          {user && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0, marginTop: 12 }}>
            {isEmployee(user) && (
              // 직원·관리자만 보이는 사내 게시판(인트라넷) 바로가기. 로그아웃 왼쪽, 파란 테두리로 구분한다.
              <Link
                to="/board"
                style={{
                  padding: "8px 16px",
                  fontSize: 14,
                  fontWeight: 600,
                  borderRadius: 8,
                  border: "1px solid var(--color-primary)",
                  backgroundColor: "transparent",
                  color: "var(--color-primary)",
                  textDecoration: "none",
                  transition: "background-color 0.2s",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(37, 99, 235, 0.08)")}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
              >
                인트라넷 접속
              </Link>
            )}
            {/* 제목 줄 맨 오른쪽의 로그아웃. 속은 비우고 테두리·글자만 붉게, hover 시 연하게 채워진다. */}
            <button
              type="button"
              onClick={handleLogout}
              style={{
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
          </div>
          )}
          </div>
          <p style={{ margin: 0, fontSize: 14, color: "var(--color-text-muted)" }}>계정 정보와 내 활동을 한곳에서 확인할 수 있습니다.</p>
        </div>

        {!user && <LogoLoader />}

        {user && (
          <>
            <ProfileCard user={user} onSaved={refreshUser} />
            <PasswordCard onChanged={handlePasswordChanged} />

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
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
