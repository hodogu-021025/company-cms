import { useState, type FocusEvent, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { LogoLoader } from "../components/LogoLoader";
import { inputStyle, labelStyle, verifyButtonStyle } from "../styles/shared";
import { EMAIL_PATTERN, formatCountdown, useEmailVerification } from "../auth/useEmailVerification";
import { PasswordInput } from "../components/PasswordInput";
import { useTheme } from "../theme/ThemeContext";
import logoIcon from "../image/company_logo.webp";

// 가입 때는 하이픈 없이 010으로 시작하는 휴대폰 번호 11자리만 받는다 (서버 SignupRequest 와 같은 규칙)
const PHONE_PATTERN = /^010\d{8}$/;
const PHONE_ERROR = "전화번호는 010으로 시작하는 숫자 11자리로 입력해주세요. (예: 01012345678)";
// 아이디: 영문으로 시작하는 4~30자 영문·숫자·밑줄 (서버 SignupRequest 와 같은 규칙. 숫자만으로 된 아이디는 받지 않는다)
const USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{3,29}$/;
const USERNAME_ERROR = "아이디는 영문으로 시작하는 4~30자의 영문·숫자·밑줄(_)로 입력해주세요.";
// 확인 결과를 보여 주는 칸의 테두리. 상태로만 정한다(틀리면 빨강 > 입력 중이면 파랑 > 기본).
// 다른 칸처럼 포커스 때 DOM 색을 직접 바꾸면 React 가 다시 그린 테두리와 섞여 빨강이 사라진다
function fieldBorder(invalid: boolean, focused: boolean): string {
  const color = invalid ? "var(--color-danger)" : focused ? "var(--color-primary)" : "var(--color-border)";
  return `1px solid ${color}`;
}

export function SignupPage() {
  const { user, login } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  // 이메일 인증은 마이페이지 이메일 변경과 같은 훅으로 한다 (auth/useEmailVerification)
  const verification = useEmailVerification(email);
  const { emailVerified, verifiedToken, codeSent, sendingCode, code, setCode, verifying, emailNotice, emailError, codeSecondsLeft, resendSecondsLeft, codeExpired, sendCode, verifyCode } = verification;
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // 확인 칸에 뭔가 적었는데 비밀번호와 다르면 칸 아래에 바로 알려 준다 (비어 있을 때는 아직 입력 전이라 조용히 둔다)
  const passwordMismatch = passwordConfirm !== "" && passwordConfirm !== password;
  const [confirmFocused, setConfirmFocused] = useState(false);
  // 전화번호는 입력 도중에는 조용히 두고, 칸을 한 번 벗어난 뒤(또는 가입을 누른 뒤)부터 형식 오류를 보여 준다
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const phoneInvalid = phoneTouched && !PHONE_PATTERN.test(phoneNumber);

  function changeEmail(value: string) {
    setEmail(value);
    verification.onEmailChange(value);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!USERNAME_PATTERN.test(username)) {
      setError(USERNAME_ERROR);
      return;
    }
    if (!emailVerified) {
      setError("이메일 인증을 완료해주세요.");
      return;
    }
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
        body: JSON.stringify({ username, password, fullName, phoneNumber, email, emailVerificationToken: verifiedToken }),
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

  // 이미 로그인한 사람에게는 가입 폼을 보여 주지 않고 홈으로 돌려보낸다
  if (user) {
    return <Navigate to="/" replace />;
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
                aria-describedby="username-hint"
                style={inputStyle}
              />
              <p id="username-hint" style={{ margin: "6px 0 0", fontSize: 12, color: "var(--color-text-muted)" }}>
                영문으로 시작하는 4~30자 (영문·숫자·밑줄)
              </p>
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
              {/* 이메일 칸 오른쪽에 인증코드 발송 버튼. 인증이 끝나면 버튼 자리에 확인 표시 */}
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => changeEmail(e.target.value)}
                  onFocus={focusInput}
                  onBlur={blurInput}
                  autoComplete="email"
                  placeholder="example@star.com"
                  required
                  aria-describedby={emailError ? "emailError" : emailNotice ? "emailNotice" : undefined}
                  style={{ ...inputStyle, flex: 1, minWidth: 0 }}
                />
                {emailVerified ? (
                  <span role="status" aria-label="이메일 인증 완료" style={{ ...verifyButtonStyle, backgroundColor: "transparent", color: "var(--color-success, #16a34a)", border: "1px solid currentColor", cursor: "default" }}>
                    인증 완료
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void sendCode()}
                    disabled={!EMAIL_PATTERN.test(email.trim()) || sendingCode || (codeSent && resendSecondsLeft > 0)}
                    style={{
                      ...verifyButtonStyle,
                      opacity: !EMAIL_PATTERN.test(email.trim()) || sendingCode || (codeSent && resendSecondsLeft > 0) ? 0.5 : 1,
                    }}
                  >
                    {sendingCode ? <LogoLoader inline label="발송 중" /> : codeSent ? (resendSecondsLeft > 0 ? `재발송 ${resendSecondsLeft}초` : "재발송") : "인증코드 발송"}
                  </button>
                )}
              </div>
              {emailNotice && !emailVerified && (
                <p id="emailNotice" style={{ color: "var(--color-text-muted)", fontSize: 12, margin: "6px 0 0", whiteSpace: "pre-line" }}>
                  {emailNotice}
                </p>
              )}
              {codeSent && !emailVerified && (
                <div style={{ marginTop: 8 }}>
                  <label htmlFor="emailCode" style={{ ...labelStyle, fontSize: 12 }}>
                    인증코드 {codeExpired ? <span style={{ color: "var(--color-danger)", fontWeight: 400 }}>· 만료됨, 다시 발송해주세요</span> : <span style={{ color: "var(--color-text-muted)", fontWeight: 400 }}>· 남은 시간 {formatCountdown(codeSecondsLeft)}</span>}
                  </label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      id="emailCode"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      onKeyDown={(e) => {
                        // 코드 칸에서 Enter 는 가입이 아니라 코드 확인
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void verifyCode();
                        }
                      }}
                      onFocus={focusInput}
                      onBlur={blurInput}
                      placeholder="6자리 숫자"
                      maxLength={6}
                      disabled={codeExpired}
                      style={{ ...inputStyle, flex: 1, minWidth: 0, letterSpacing: 4 }}
                    />
                    <button
                      type="button"
                      onClick={() => void verifyCode()}
                      disabled={code.length !== 6 || verifying || codeExpired}
                      style={{ ...verifyButtonStyle, opacity: code.length !== 6 || verifying || codeExpired ? 0.5 : 1 }}
                    >
                      {verifying ? <LogoLoader inline label="확인 중" /> : "확인"}
                    </button>
                  </div>
                </div>
              )}
              {emailError && (
                <p id="emailError" style={{ color: "var(--color-danger)", fontSize: 12, margin: "6px 0 0" }}>
                  {emailError}
                </p>
              )}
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
              {submitting ? <LogoLoader inline label="가입 중" /> : "회원가입"}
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
