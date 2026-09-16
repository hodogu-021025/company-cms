import { useState, type FocusEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { inputStyle, labelStyle } from "../styles/shared";
import { PasswordInput } from "../components/PasswordInput";
import { useTheme } from "../theme/ThemeContext";
import logoIcon from "../image/company_logo.webp";

// 가입 때는 하이픈 없이 010으로 시작하는 휴대폰 번호 11자리만 받는다 (서버 SignupRequest 와 같은 규칙)
const PHONE_PATTERN = /^010\d{8}$/;
const PHONE_ERROR = "전화번호는 010으로 시작하는 숫자 11자리로 입력해주세요. (예: 01012345678)";

// 확인 결과를 보여 주는 칸의 테두리. 상태로만 정한다(틀리면 빨강 > 입력 중이면 파랑 > 기본).
// 다른 칸처럼 포커스 때 DOM 색을 직접 바꾸면 React 가 다시 그린 테두리와 섞여 빨강이 사라진다
function fieldBorder(invalid: boolean, focused: boolean): string {
  const color = invalid ? "var(--color-danger)" : focused ? "var(--color-primary)" : "var(--color-border)";
  return `1px solid ${color}`;
}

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
  const [confirmFocused, setConfirmFocused] = useState(false);
  // 전화번호는 입력 도중에는 조용히 두고, 칸을 한 번 벗어난 뒤(또는 가입을 누른 뒤)부터 형식 오류를 보여 준다
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const phoneInvalid = phoneTouched && !PHONE_PATTERN.test(phoneNumber);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== passwordConfirm) {
      setError("비밀번호가 일치하지 않습니다.");
      return;
    }
    if (!PHONE_PATTERN.test(phoneNumber)) {
      setPhoneTouched(true);
      setError(PHONE_ERROR);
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
                style={{ ...inputStyle, border: fieldBorder(passwordMismatch, confirmFocused) }}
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
                inputMode="numeric"
                value={phoneNumber}
                // 숫자만 남긴다. 010-1234-5678 을 붙여 넣어도 01012345678 이 된다
                onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, "").slice(0, 11))}
                onFocus={() => setPhoneFocused(true)}
                onBlur={() => {
                  setPhoneFocused(false);
                  if (phoneNumber !== "") setPhoneTouched(true);
                }}
                autoComplete="tel"
                placeholder="01012345678"
                maxLength={11}
                required
                aria-invalid={phoneInvalid}
                aria-describedby="phoneNumberHelp"
                style={{ ...inputStyle, border: fieldBorder(phoneInvalid, phoneFocused) }}
              />
              <p
                id="phoneNumberHelp"
                style={{ color: phoneInvalid ? "var(--color-danger)" : "var(--color-text-muted)", fontSize: 12, margin: "6px 0 0" }}
              >
                {phoneInvalid ? PHONE_ERROR : "하이픈(-) 없이 숫자만 입력해주세요."}
              </p>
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
