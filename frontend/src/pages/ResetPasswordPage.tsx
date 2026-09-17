import { useEffect, useState, type FocusEvent, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import { Header } from "../components/Header";
import { LogoLoader } from "../components/LogoLoader";
import { PasswordInput } from "../components/PasswordInput";
import { inputStyle, labelStyle } from "../styles/shared";
import { useTheme } from "../theme/ThemeContext";
import logoIcon from "../image/company_logo.webp";
import { AuthCard, primaryButtonStyle, sideButtonStyle } from "../components/AuthCard";

// 인증코드 유효 시간과 재발송 간격 (서버 EmailVerificationService 와 같다)
const CODE_TTL_SECONDS = 10 * 60;
const RESEND_SECONDS = 60;

function formatCountdown(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, "0")}`;
}

// 비밀번호 찾기(재설정): 아이디 + 이메일 → 인증코드 → 새 비밀번호. 세 단계를 한 카드에서 순서대로 연다
export function ResetPasswordPage() {
  const { theme } = useTheme();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  // 1단계: 코드 발송
  const [sendingCode, setSendingCode] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // 2단계: 코드 확인 → 토큰
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  // 3단계: 새 비밀번호
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const elapsed = sentAt === null ? 0 : Math.floor((now - sentAt) / 1000);
  const codeSecondsLeft = sentAt === null ? 0 : Math.max(0, CODE_TTL_SECONDS - elapsed);
  const resendSecondsLeft = sentAt === null ? 0 : Math.max(0, RESEND_SECONDS - elapsed);
  const codeExpired = codeSent && codeSecondsLeft === 0;
  const canSend = username.trim() !== "" && email.trim() !== "" && !sendingCode && !(codeSent && resendSecondsLeft > 0);
  const passwordMismatch = passwordConfirm !== "" && passwordConfirm !== password;

  useEffect(() => {
    if (sentAt === null || token !== null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sentAt, token]);

  async function sendCode() {
    if (!canSend) return;
    setSendingCode(true);
    setError(null);
    try {
      const result = await apiJson<{ message: string }>("/auth/password/send-code", {
        method: "POST",
        body: JSON.stringify({ username: username.trim(), email: email.trim() }),
      });
      setCodeSent(true);
      setCode("");
      setSentAt(Date.now());
      setNow(Date.now());
      setNotice(result.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "인증코드를 보내지 못했습니다.");
    } finally {
      setSendingCode(false);
    }
  }

  async function verifyCode() {
    if (code.length !== 6 || verifying) return;
    setVerifying(true);
    setError(null);
    try {
      const result = await apiJson<{ token: string }>("/auth/password/verify", { method: "POST", body: JSON.stringify({ email: email.trim(), code }) });
      setToken(result.token);
      setNotice(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "인증코드를 확인하지 못했습니다.");
    } finally {
      setVerifying(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (token === null || submitting) return;
    if (password !== passwordConfirm) {
      setError("비밀번호가 일치하지 않습니다.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await apiJson<{ message: string }>("/auth/password/reset", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), token, newPassword: password }),
      });
      setDone(result.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "비밀번호를 바꾸지 못했습니다.");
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

  const identityLocked = codeSent; // 코드를 보낸 뒤에는 아이디·이메일을 고정한다 (바꾸려면 새로고침)

  return (
    <div>
      <Header />
      <AuthCard logo={logoIcon} dark={theme === "dark"} title="비밀번호 찾기" description="아이디와 가입 이메일을 확인한 뒤 새 비밀번호를 정합니다.">
        {done ? (
          <div>
            <p role="status" style={{ fontSize: 14, lineHeight: 1.6, color: "var(--color-text)", margin: "0 0 20px", textAlign: "center", whiteSpace: "pre-line" }}>
              {done}
            </p>
            <Link to="/login" style={{ ...primaryButtonStyle, display: "block", textAlign: "center", textDecoration: "none" }}>
              로그인으로
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 16 }}>
              <label htmlFor="username" style={labelStyle}>
                아이디
              </label>
              <input id="username" value={username} onChange={(e) => setUsername(e.target.value)} onFocus={focusInput} onBlur={blurInput} autoComplete="username" readOnly={identityLocked} required style={inputStyle} />
            </div>

            <div style={{ marginBottom: 16 }}>
              <label htmlFor="email" style={labelStyle}>
                이메일
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onFocus={focusInput}
                  onBlur={blurInput}
                  autoComplete="email"
                  placeholder="example@star.com"
                  readOnly={identityLocked}
                  required
                  style={{ ...inputStyle, flex: 1, minWidth: 0 }}
                />
                {token === null && (
                  <button type="button" onClick={() => void sendCode()} disabled={!canSend} style={{ ...sideButtonStyle, opacity: canSend ? 1 : 0.5 }}>
                    {sendingCode ? <LogoLoader inline label="발송 중" /> : codeSent ? (resendSecondsLeft > 0 ? `재발송 ${resendSecondsLeft}초` : "재발송") : "인증코드 발송"}
                  </button>
                )}
                {token !== null && (
                  <span role="status" aria-label="이메일 인증 완료" style={{ ...sideButtonStyle, backgroundColor: "transparent", color: "var(--color-success, #16a34a)", border: "1px solid currentColor", cursor: "default" }}>
                    인증 완료
                  </span>
                )}
              </div>
              {notice && token === null && <p style={{ color: "var(--color-text-muted)", fontSize: 12, margin: "6px 0 0", whiteSpace: "pre-line" }}>{notice}</p>}
              {codeSent && token === null && (
                <div style={{ marginTop: 8 }}>
                  <label htmlFor="emailCode" style={{ ...labelStyle, fontSize: 12 }}>
                    인증코드{" "}
                    {codeExpired ? (
                      <span style={{ color: "var(--color-danger)", fontWeight: 400 }}>· 만료됨, 다시 발송해주세요</span>
                    ) : (
                      <span style={{ color: "var(--color-text-muted)", fontWeight: 400 }}>· 남은 시간 {formatCountdown(codeSecondsLeft)}</span>
                    )}
                  </label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      id="emailCode"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      onKeyDown={(e) => {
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
                    <button type="button" onClick={() => void verifyCode()} disabled={code.length !== 6 || verifying || codeExpired} style={{ ...sideButtonStyle, opacity: code.length !== 6 || verifying || codeExpired ? 0.5 : 1 }}>
                      {verifying ? <LogoLoader inline label="확인 중" /> : "확인"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {token !== null && (
              <>
                <div style={{ marginBottom: 16 }}>
                  <label htmlFor="password" style={labelStyle}>
                    새 비밀번호
                  </label>
                  <PasswordInput id="password" value={password} onChange={(e) => setPassword(e.target.value)} onFocus={focusInput} onBlur={blurInput} autoComplete="new-password" required minLength={8} style={inputStyle} />
                </div>
                <div style={{ marginBottom: 8 }}>
                  <label htmlFor="passwordConfirm" style={labelStyle}>
                    새 비밀번호 확인
                  </label>
                  <PasswordInput
                    id="passwordConfirm"
                    value={passwordConfirm}
                    onChange={(e) => setPasswordConfirm(e.target.value)}
                    autoComplete="new-password"
                    required
                    aria-invalid={passwordMismatch}
                    aria-describedby={passwordMismatch ? "passwordConfirmError" : undefined}
                    style={{ ...inputStyle, border: `1px solid ${passwordMismatch ? "var(--color-danger)" : "var(--color-border)"}` }}
                  />
                  {passwordMismatch && (
                    <p id="passwordConfirmError" style={{ color: "var(--color-danger)", fontSize: 12, margin: "6px 0 0" }}>
                      비밀번호가 일치하지 않습니다.
                    </p>
                  )}
                </div>
              </>
            )}

            {error && <p style={{ color: "var(--color-danger)", fontSize: 13, margin: "8px 0 0" }}>{error}</p>}

            {token !== null && (
              <button type="submit" disabled={submitting || password.length < 8 || passwordMismatch} style={{ ...primaryButtonStyle, opacity: submitting || password.length < 8 || passwordMismatch ? 0.6 : 1 }}>
                {submitting ? <LogoLoader inline label="바꾸는 중" /> : "비밀번호 변경"}
              </button>
            )}
          </form>
        )}
        <p style={{ textAlign: "center", fontSize: 13, marginTop: 20, color: "var(--color-text-muted)" }}>
          <Link to="/find-id" style={{ color: "var(--color-primary)", fontWeight: 600 }}>
            아이디 찾기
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
