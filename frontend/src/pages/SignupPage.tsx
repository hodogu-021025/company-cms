import { useEffect, useState, type FocusEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { LogoLoader } from "../components/LogoLoader";
import { inputStyle, labelStyle } from "../styles/shared";
import { PasswordInput } from "../components/PasswordInput";
import { useTheme } from "../theme/ThemeContext";
import logoIcon from "../image/company_logo.webp";

// 가입 때는 하이픈 없이 010으로 시작하는 휴대폰 번호 11자리만 받는다 (서버 SignupRequest 와 같은 규칙)
const PHONE_PATTERN = /^010\d{8}$/;
const PHONE_ERROR = "전화번호는 010으로 시작하는 숫자 11자리로 입력해주세요. (예: 01012345678)";
// 서버 EmailCodeRequest 의 @Email 과 비슷한 수준의 형식 검사 (발송 버튼을 켤지 정할 때만 쓴다)
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// 인증코드 유효 시간과 재발송 간격 (서버 EmailVerificationService 와 같다)
const CODE_TTL_SECONDS = 10 * 60;
const RESEND_SECONDS = 60;

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// 확인 결과를 보여 주는 칸의 테두리. 상태로만 정한다(틀리면 빨강 > 입력 중이면 파랑 > 기본).
// 다른 칸처럼 포커스 때 DOM 색을 직접 바꾸면 React 가 다시 그린 테두리와 섞여 빨강이 사라진다
// 이메일 칸 옆 "인증코드 발송"·"확인" 버튼
const verifyButtonStyle = {
  flexShrink: 0,
  padding: "0 14px",
  fontSize: 13,
  fontWeight: 600,
  whiteSpace: "nowrap",
  color: "var(--color-primary-text)",
  backgroundColor: "var(--color-primary)",
  border: "none",
  borderRadius: 8,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
} as const;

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
  // 이메일 인증: 코드 발송 → 코드 입력 → 확인하면 서버가 준 토큰을 가입 요청에 싣는다.
  // verifiedEmail 은 토큰을 받은 이메일. 그 뒤에 이메일을 고치면 인증이 풀린다
  const [codeSent, setCodeSent] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifiedToken, setVerifiedToken] = useState<string | null>(null);
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  // 코드 남은 시간과 재발송까지 남은 시간 (초). 발송 시각을 기준으로 1초마다 다시 센다
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // 확인 칸에 뭔가 적었는데 비밀번호와 다르면 칸 아래에 바로 알려 준다 (비어 있을 때는 아직 입력 전이라 조용히 둔다)
  const passwordMismatch = passwordConfirm !== "" && passwordConfirm !== password;
  const [confirmFocused, setConfirmFocused] = useState(false);
  // 전화번호는 입력 도중에는 조용히 두고, 칸을 한 번 벗어난 뒤(또는 가입을 누른 뒤)부터 형식 오류를 보여 준다
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const phoneInvalid = phoneTouched && !PHONE_PATTERN.test(phoneNumber);

  const emailVerified = verifiedToken !== null && verifiedEmail === email.trim().toLowerCase();
  const elapsed = sentAt === null ? 0 : Math.floor((now - sentAt) / 1000);
  const codeSecondsLeft = sentAt === null ? 0 : Math.max(0, CODE_TTL_SECONDS - elapsed);
  const resendSecondsLeft = sentAt === null ? 0 : Math.max(0, RESEND_SECONDS - elapsed);
  const codeExpired = codeSent && codeSecondsLeft === 0;

  useEffect(() => {
    if (sentAt === null || emailVerified) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sentAt, emailVerified]);

  async function sendCode() {
    const target = email.trim();
    if (!EMAIL_PATTERN.test(target) || sendingCode) return;
    setSendingCode(true);
    setEmailError(null);
    setEmailNotice(null);
    try {
      const result = await apiJson<{ message: string }>("/auth/email/send-code", { method: "POST", body: JSON.stringify({ email: target }) });
      setCodeSent(true);
      setCode("");
      setSentAt(Date.now());
      setNow(Date.now());
      setEmailNotice(result.message);
    } catch (err) {
      setEmailError(err instanceof ApiError ? err.message : "인증코드를 보내지 못했습니다.");
    } finally {
      setSendingCode(false);
    }
  }

  async function verifyCode() {
    if (code.trim().length !== 6 || verifying) return;
    setVerifying(true);
    setEmailError(null);
    try {
      const result = await apiJson<{ token: string }>("/auth/email/verify", { method: "POST", body: JSON.stringify({ email: email.trim(), code: code.trim() }) });
      setVerifiedToken(result.token);
      setVerifiedEmail(email.trim().toLowerCase());
      setEmailNotice(null);
    } catch (err) {
      setEmailError(err instanceof ApiError ? err.message : "인증코드를 확인하지 못했습니다.");
    } finally {
      setVerifying(false);
    }
  }

  function changeEmail(value: string) {
    setEmail(value);
    // 인증 뒤에 이메일을 고치면 처음부터 다시 (토큰은 그 이메일에만 맞는다)
    if (verifiedToken !== null && value.trim().toLowerCase() !== verifiedEmail) {
      setVerifiedToken(null);
      setVerifiedEmail("");
      setCodeSent(false);
      setSentAt(null);
      setCode("");
      setEmailNotice(null);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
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
