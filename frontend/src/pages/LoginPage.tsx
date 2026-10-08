import { useState, type FocusEvent, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { LogoLoader } from "../components/LogoLoader";
import { inputStyle } from "../styles/shared";
import { PasswordInput } from "../components/PasswordInput";
import { useTheme } from "../theme/ThemeContext";
import logoIcon from "../image/company_logo.webp";


export function LoginPage() {
  const { user, login } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();
  // 로그인이 필요한 화면(RequireAuth 등)에서 보내졌으면 로그인 뒤 그 화면으로 돌아간다. 이 사이트 안 주소만 받는다
  const from = (useLocation().state as { from?: unknown } | null)?.from;
  const returnTo = typeof from === "string" && from.startsWith("/") && !from.startsWith("//") ? from : "/";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [autoLogin, setAutoLogin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password, autoLogin);
      navigate(returnTo, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "로그인에 실패했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  function focusInput(e: FocusEvent<HTMLInputElement>) {
    e.currentTarget.style.borderColor = "var(--color-primary)";
  }
  function blurInput(e: FocusEvent<HTMLInputElement>) {
    e.currentTarget.style.borderColor = "var(--color-border)";
  }

  // 이미 로그인한 상태로 주소를 치거나 뒤로가기로 돌아오면 폼을 보여 주지 않고 돌려보낸다
  if (user) {
    return <Navigate to={returnTo} replace />;
  }

  return (
    <div>
      <Header />
      <div
        style={{
          minHeight: "80vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 16px",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 360,
            backgroundColor: "var(--color-surface)",
            border: "1px solid var(--color-border)",
            borderRadius: 16,
            boxShadow: "0 12px 32px rgba(0, 0, 0, 0.08)",
            padding: "40px 32px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
            <img src={logoIcon} alt="" height={48} style={{ filter: theme === "dark" ? "invert(1)" : "none" }} />
          </div>
          <h1 style={{ textAlign: "center", fontSize: 20, margin: "0 0 32px", color: "var(--color-text)" }}>
            로그인
          </h1>

          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 16 }}>
              <label
                htmlFor="username"
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--color-text-muted)",
                  marginBottom: 6,
                }}
              >
                아이디
              </label>
              <input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onFocus={focusInput}
                onBlur={blurInput}
                autoComplete="username"
                style={inputStyle}
              />
            </div>

            <div style={{ marginBottom: 8 }}>
              <label
                htmlFor="password"
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--color-text-muted)",
                  marginBottom: 6,
                }}
              >
                비밀번호
              </label>
              <PasswordInput
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onFocus={focusInput}
                onBlur={blurInput}
                autoComplete="current-password"
                style={inputStyle}
              />
            </div>

            <label
              htmlFor="autoLogin"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontSize: 13,
                color: "var(--color-text-muted)",
                cursor: "pointer",
                userSelect: "none",
              }}
            >
              <input
                id="autoLogin"
                type="checkbox"
                checked={autoLogin}
                onChange={(e) => setAutoLogin(e.target.checked)}
                style={{ width: 13, height: 13, cursor: "pointer", accentColor: "var(--color-primary)" }}
              />
              자동 로그인
            </label>

            {error && (
              <p role="alert" style={{ color: "var(--color-danger)", fontSize: 13, margin: "8px 0 0" }}>{error}</p>
            )}

            <button
              type="submit"
              disabled={submitting}
              style={{
                width: "100%",
                marginTop: 30,
                padding: "12px",
                fontSize: 15,
                fontWeight: 600,
                color: "var(--color-primary-text)",
                backgroundColor: "var(--color-primary)",
                border: "none",
                borderRadius: 8,
                cursor: submitting ? "default" : "pointer",
                opacity: submitting ? 0.7 : 1,
              }}
            >
              {submitting ? <LogoLoader inline label="로그인 중" /> : "로그인"}
            </button>

            <Link
              to="/signup"
              style={{
                display: "block",
                width: "100%",
                marginTop: 10,
                padding: "12px",
                fontSize: 15,
                fontWeight: 600,
                textAlign: "center",
                color: "var(--color-primary)",
                backgroundColor: "transparent",
                border: "1px solid var(--color-primary)",
                borderRadius: 8,
                boxSizing: "border-box",
                textDecoration: "none",
              }}
            >
              회원가입
            </Link>
            <p style={{ textAlign: "center", fontSize: 13, margin: "16px 0 0", color: "var(--color-text-muted)" }}>
              <Link to="/find-id" style={{ color: "var(--color-primary)", fontWeight: 600 }}>
                아이디 찾기
              </Link>
              {" · "}
              <Link to="/reset-password" style={{ color: "var(--color-primary)", fontWeight: 600 }}>
                비밀번호 찾기
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
