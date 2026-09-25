import { useEffect, useState } from "react";
import { ApiError, apiJson } from "../api/client";

// 이메일 인증 (회원가입·마이페이지 이메일 변경이 같이 쓴다).
//  코드 발송(/auth/email/send-code) → 코드 입력 → 확인(/auth/email/verify)하면 서버가 준 토큰을 요청에 싣는다.
//  토큰은 확인한 그 이메일에만 맞으므로, 그 뒤에 이메일을 고치면 인증이 풀린다 (onEmailChange).
//  서버는 이미 가입된 이메일이면 코드 대신 "이미 가입됨" 메일을 보내고 같은 답을 돌려준다 (가입 여부가 새지 않게)

// 서버 EmailCodeRequest 의 @Email 과 비슷한 수준의 형식 검사 (발송 버튼을 켤지 정할 때만 쓴다)
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// 인증코드 유효 시간과 재발송 간격 (서버 EmailVerificationService 와 같다)
export const CODE_TTL_SECONDS = 10 * 60;
export const RESEND_SECONDS = 60;

export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function useEmailVerification(email: string) {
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

  const emailVerified = verifiedToken !== null && verifiedEmail === email.trim().toLowerCase();
  const elapsed = sentAt === null ? 0 : Math.floor((now - sentAt) / 1000);
  const codeSecondsLeft = sentAt === null ? 0 : Math.max(0, CODE_TTL_SECONDS - elapsed);
  const resendSecondsLeft = sentAt === null ? 0 : Math.max(0, RESEND_SECONDS - elapsed);
  const codeExpired = codeSent && codeSecondsLeft === 0;
  const canSend = EMAIL_PATTERN.test(email.trim()) && !sendingCode && !(codeSent && resendSecondsLeft > 0);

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

  function reset() {
    setVerifiedToken(null);
    setVerifiedEmail("");
    setCodeSent(false);
    setSentAt(null);
    setCode("");
    setEmailNotice(null);
    setEmailError(null);
  }

  // 이메일 칸이 바뀔 때 부른다. 인증 뒤에 다른 주소로 고치면 처음부터 다시 (토큰은 그 이메일에만 맞는다)
  function onEmailChange(value: string) {
    if (verifiedToken !== null && value.trim().toLowerCase() !== verifiedEmail) reset();
  }

  return {
    emailVerified,
    verifiedToken,
    codeSent,
    sendingCode,
    code,
    setCode,
    verifying,
    emailNotice,
    emailError,
    codeSecondsLeft,
    resendSecondsLeft,
    codeExpired,
    canSend,
    sendCode,
    verifyCode,
    onEmailChange,
    reset,
  };
}
