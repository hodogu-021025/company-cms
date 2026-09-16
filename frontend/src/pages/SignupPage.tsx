import { useState, type FocusEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { inputStyle, labelStyle } from "../styles/shared";
import { PasswordInput } from "../components/PasswordInput";
import { useTheme } from "../theme/ThemeContext";
import logoIcon from "../image/company_logo.webp";


export function SignupPage() {
  const { login } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // 확인 칸에 뭔가 적었는데 비밀번호와 다르면 칸 아래에 바로 알려 준다 (비어 있을 때는 아직 입력 전이라 조용히 둔다)
  const passwordMismatch = passwordConfirm !== "" && passwordConfirm !== password;
  // 확인 칸의 테두리는 상태로만 정한다(다르면 빨강 > 입력 중이면 파랑 > 기본).
  // 다른 칸처럼 포커스 때 DOM 색을 직접 바꾸면 React 가 다시 그린 테두리와 섞여 빨강이 사라진다
  const [confirmFocused, setConfirmFocused] = useState(false);
  const confirmBorder = passwordMismatch ? "var(--color-danger)" : confirmFocused ? "var(--color-primary)" : "var(--color-border)";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== passwordConfirm) {
      setError("비밀번호가 일치하지 않습니다.");
      return;
    }
    setSubmitting(true);
    try {
      await apiJson<{ userId: number }>("/auth/signup", {
        method: "POST",
        body: JSON.stringify({ username, password, fullName, phoneNumber, email }),
      });
      // 가입 직후 바로 로그인 상태로 이어준다.
      await login(username, password);
      navigate("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "회원가입에 실패했습니다.");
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
          <h1 style={{ textAlign: "center", fontSize: 20, margin: "0 0 8px", color: "var(--color-text)" }}>
            회원가입
          </h1>
          <p style={{ textAlign: "center", fontSize: 13, margin: "0 0 32px", color: "var(--color-text-muted)" }}>
            가입하면 AI 월정액 구독을 이용하실 수 있습니다.
          </p>

          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 16 }}>
              <label htmlFor="username" style={labelStyle}>
                아이디
              </label>
              <input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onFocus={focusInput}
                onBlur={blurInput}
                autoComplete="username"
                required
                style={inputStyle}
              />
            </div>

            <div style={{ marginBottom: 16 }}>
              <label htmlFor="password" style={labelStyle}>
                비밀번호
              </label>
              <PasswordInput
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onFocus={focusInput}
                onBlur={blurInput}
                autoComplete="new-password"
                required
                minLength={8}
                style={inputStyle}
              />
            </div>

            <div style={{ marginBottom: 16 }}>
              <label htmlFor="passwordConfirm" style={labelStyle}>
                비밀번호 확인
              </label>
              <PasswordInput
                id="passwordConfirm"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                onFocus={() => setConfirmFocused(true)}
                onBlur={() => setConfirmFocused(false)}
                autoComplete="new-password"
                required
                aria-invalid={passwordMismatch}
                aria-describedby={passwordMismatch ? "passwordConfirmError" : undefined}
                style={{ ...inputStyle, border: `1px solid ${confirmBorder}` }}
              />
              {passwordMismatch && (
                <p id="passwordConfirmError" style={{ color: "var(--color-danger)", fontSize: 12, margin: "6px 0 0" }}>
                  비밀번호가 일치하지 않습니다.
                </p>
              )}
            </div>

            <div style={{ marginBottom: 16 }}>
              <label htmlFor="fullName" style={labelStyle}>
                이름
              </label>
              <input
                id="fullName"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                onFocus={focusInput}
                onBlur={blurInput}
                autoComplete="name"
                required
                style={inputStyle}
              />
            </div>

            <div style={{ marginBottom: 16 }}>
              <label htmlFor="phoneNumber" style={labelStyle}>
                전화번호
              </label>
              <input
                id="phoneNumber"
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                onFocus={focusInput}
                onBlur={blurInput}
                autoComplete="tel"
                placeholder="010-1234-5678"
                required
                style={inputStyle}
              />
            </div>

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

            <button
              type="submit"
              disabled={submitting}
              style={{
                width: "100%",
                marginTop: 24,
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
              {submitting ? "가입 중..." : "회원가입"}
            </button>
          </form>

          <p style={{ textAlign: "center", fontSize: 13, marginTop: 20, color: "var(--color-text-muted)" }}>
            이미 계정이 있으신가요?{" "}
            <Link to="/login" style={{ color: "var(--color-primary)", fontWeight: 600 }}>
              로그인
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
