import { useState, type FocusEvent, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import { Header } from "../components/Header";
import { LogoLoader } from "../components/LogoLoader";
import { inputStyle, labelStyle } from "../styles/shared";
import { useTheme } from "../theme/ThemeContext";
import logoIcon from "../image/company_logo.webp";
import { AuthCard, primaryButtonStyle } from "../components/AuthCard";

// 아이디 찾기: 가입 이메일을 적으면 그 주소로 아이디를 보낸다. 가입 여부는 화면에 드러내지 않는다 (서버가 같은 답을 준다)
export function FindIdPage() {
  const { theme } = useTheme();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await apiJson<{ message: string }>("/auth/find-id", { method: "POST", body: JSON.stringify({ email: email.trim() }) });
      setSent(result.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "요청을 보내지 못했습니다.");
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

  return (
    <div>
      <Header />
      <AuthCard logo={logoIcon} dark={theme === "dark"} title="아이디 찾기" description="가입할 때 적은 이메일로 아이디를 보내 드립니다.">
        {sent ? (
          <div>
            <p role="status" style={{ fontSize: 14, lineHeight: 1.6, color: "var(--color-text)", margin: "0 0 20px", textAlign: "center", whiteSpace: "pre-line" }}>
              {sent}
            </p>
            <Link to="/login" style={{ ...primaryButtonStyle, display: "block", textAlign: "center", textDecoration: "none" }}>
              로그인으로
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 8 }}>
              <label htmlFor="email" style={labelStyle}>
                이메일
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onFocus={focusInput}
                onBlur={blurInput}
                autoComplete="email"
                placeholder="example@star.com"
                required
                style={inputStyle}
              />
            </div>
            {error && <p style={{ color: "var(--color-danger)", fontSize: 13, margin: "8px 0 0" }}>{error}</p>}
            <button type="submit" disabled={submitting || email.trim() === ""} style={{ ...primaryButtonStyle, opacity: submitting || email.trim() === "" ? 0.6 : 1 }}>
              {submitting ? <LogoLoader inline label="보내는 중" /> : "아이디 보내기"}
            </button>
          </form>
        )}
        <p style={{ textAlign: "center", fontSize: 13, marginTop: 20, color: "var(--color-text-muted)" }}>
          <Link to="/reset-password" style={{ color: "var(--color-primary)", fontWeight: 600 }}>
            비밀번호 찾기
          </Link>
          {" · "}
          <Link to="/login" style={{ color: "var(--color-primary)", fontWeight: 600 }}>
            로그인
          </Link>
        </p>
      </AuthCard>
    </div>
  );
}
