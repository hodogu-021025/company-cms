import { useState, type CSSProperties, type FormEvent, type MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { isIntranetPath } from "../data/navMenus";
import { ApiError, apiJson } from "../api/client";
import { isAdmin, isCustomer, isEmployee, isMember, type CurrentUser } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { inputStyle as sharedInputStyle, panelCardStyle, verifyButtonStyle } from "../styles/shared";
import { formatCountdown, useEmailVerification } from "../auth/useEmailVerification";
import { LogoLoader } from "../components/LogoLoader";
import { formatDate, formatDay } from "../lib/format";
import { nextBillingDate } from "../data/plans";
import { PasswordInput } from "../components/PasswordInput";
import { PaymentHistoryCard } from "../components/PaymentHistoryCard";

const PLAN_LABELS: Record<CurrentUser["plan"], string> = { FREE: "Free", LITE: "Lite", PRO: "Pro", SUPER: "Super" };

function roleLabel(user: CurrentUser): string {
  if (isAdmin(user)) return "관리자";
  if (isEmployee(user)) return "직원";
  return "회원";
}

const cardStyle = panelCardStyle;

const linkCardStyle: CSSProperties = {
  ...cardStyle,
  display: "block",
  padding: "18px 20px",
  textDecoration: "none",
  color: "inherit",
  transition: "border-color 0.2s, box-shadow 0.2s",
};

const inputStyle = sharedInputStyle;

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

// 계정 탈퇴: 카드 안에서는 붉은 글자 링크처럼, 확인 단계의 실행 버튼은 붉게 채운다
const dangerTextButtonStyle: CSSProperties = {
  padding: "6px 4px",
  fontSize: 13,
  fontWeight: 600,
  border: "none",
  backgroundColor: "transparent",
  color: "var(--color-danger)",
  cursor: "pointer",
  textDecoration: "underline",
  textUnderlineOffset: 3,
};
const dangerButtonStyle: CSSProperties = {
  padding: "8px 16px",
  fontSize: 14,
  fontWeight: 600,
  borderRadius: 8,
  border: "none",
  backgroundColor: "var(--color-danger)",
  color: "#fff",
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
// 회원(고객) 계정에는 카드 아래에 계정 탈퇴가 있다 (직원·관리자 계정은 관리자가 지운다)
function ProfileCard({ user, onSaved, onWithdrawn, showPlan = true }: { user: CurrentUser; showPlan?: boolean; onSaved: () => Promise<void>; onWithdrawn: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const canWithdraw = isMember(user) && !isEmployee(user);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawPassword, setWithdrawPassword] = useState("");
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  async function submitWithdraw(e: FormEvent) {
    e.preventDefault();
    if (withdrawBusy || !withdrawPassword) return;
    setWithdrawBusy(true);
    setWithdrawError(null);
    try {
      await apiJson<void>("/users/me", { method: "DELETE", body: JSON.stringify({ password: withdrawPassword }) });
      await onWithdrawn();
    } catch (err) {
      setWithdrawError(errorMessage(err, "탈퇴하지 못했습니다."));
      setWithdrawBusy(false);
    }
  }
  const [form, setForm] = useState({ fullName: user.fullName, email: user.email, phoneNumber: user.phoneNumber ?? "" });
  // 이메일을 바꿀 때만: 현재 비밀번호 (로그인된 화면을 잠깐 가로챈 사람이 이메일을 바꿔 계정을 빼앗지 못하게)
  const [emailPassword, setEmailPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // 이메일을 다른 주소로 바꾸면 가입 때와 같은 인증(코드 발송 → 확인)을 거쳐 토큰을 함께 보낸다. 그대로면 인증이 없다
  const verification = useEmailVerification(form.email);
  const emailChanged = form.email.trim().toLowerCase() !== user.email.toLowerCase();

  function startEditing() {
    setForm({ fullName: user.fullName, email: user.email, phoneNumber: user.phoneNumber ?? "" });
    setEmailPassword("");
    verification.reset();
    setError(null);
    setSaved(false);
    setEditing(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (emailChanged && !verification.emailVerified) {
      setError("이메일 인증을 완료해주세요.");
      return;
    }
    if (emailChanged && !emailPassword) {
      setError("이메일을 바꾸려면 현재 비밀번호를 입력해주세요.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiJson<void>("/users/me", { method: "PUT", body: JSON.stringify({ ...form, emailVerificationToken: emailChanged ? verification.verifiedToken : null, currentPassword: emailChanged ? emailPassword : null }) });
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
    ...(showPlan
      ? [["요금제", `${PLAN_LABELS[user.plan]}${user.subscribed ? ` (${user.billingCycle === "YEARLY" ? "연간" : "월간"} 구독 중)` : ""}`] as [string, string]]
      : []),
    // 구독 중이면 시작(변경)일과 다음 결제(자동 갱신) 예정일 (모의 결제라 실제 금액은 청구되지 않는다)
    ...(showPlan && user.subscribed && user.subscribedAt
      ? ([
          ["구독 시작일", formatDate(user.subscribedAt)],
          [
            "다음 결제 예정일",
            `${user.subscriptionEndsAt ? formatDate(user.subscriptionEndsAt) : formatDay(nextBillingDate(user.subscribedAt, user.billingCycle === "YEARLY" ? "yearly" : "monthly"))} (자동 갱신)`,
          ],
        ] as [string, string][])
      : []),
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
          {canWithdraw && !withdrawing && (
            <div style={{ marginTop: 20, paddingTop: 14, borderTop: "1px solid var(--color-border)", display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => {
                  setWithdrawing(true);
                  setWithdrawPassword("");
                  setWithdrawError(null);
                }}
                style={{ ...dangerTextButtonStyle }}
              >
                계정 탈퇴
              </button>
            </div>
          )}
          {canWithdraw && withdrawing && (
            <form onSubmit={submitWithdraw} aria-label="계정 탈퇴" style={{ marginTop: 20, paddingTop: 14, borderTop: "1px solid var(--color-border)" }}>
              <p style={{ margin: "0 0 10px", fontSize: 13, lineHeight: 1.6, color: "var(--color-text)" }}>
                탈퇴하면 계정 정보와 구독이 삭제되며 되돌릴 수 없습니다.
                <br />
                남긴 문의는 유지되지만 계정과의 연결은 끊깁니다. 계속하려면 비밀번호를 입력해주세요.
              </p>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <PasswordInput
                  aria-label="탈퇴 확인 비밀번호"
                  value={withdrawPassword}
                  onChange={(e) => setWithdrawPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="현재 비밀번호"
                  required
                  style={{ ...inputStyle, flex: 1, minWidth: 180 }}
                />
                <button type="button" onClick={() => setWithdrawing(false)} disabled={withdrawBusy} style={secondaryButtonStyle}>
                  취소
                </button>
                <button type="submit" disabled={withdrawBusy || !withdrawPassword} style={{ ...dangerButtonStyle, opacity: withdrawBusy || !withdrawPassword ? 0.6 : 1 }}>
                  {withdrawBusy ? <LogoLoader inline label="탈퇴 중" /> : "탈퇴하기"}
                </button>
              </div>
              {withdrawError && <p style={{ margin: "10px 0 0", fontSize: 13, color: "var(--color-danger)" }}>{withdrawError}</p>}
            </form>
          )}
        </>
      ) : (
        <form onSubmit={submit} style={{ display: "grid", gridTemplateColumns: "96px 1fr", rowGap: 12, columnGap: 16, alignItems: "center", fontSize: 14 }}>
          <label htmlFor="profile-fullName" style={{ color: "var(--color-text-muted)" }}>이름</label>
          <input id="profile-fullName" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required maxLength={50} autoComplete="name" style={inputStyle} />

          <span style={{ color: "var(--color-text-muted)" }}>아이디</span>
          <span style={{ color: "var(--color-text-muted)" }}>{user.username} (변경 불가)</span>

          <label htmlFor="profile-email" style={{ color: "var(--color-text-muted)", alignSelf: "start", paddingTop: 10 }}>이메일</label>
          <div>
            {/* 다른 주소로 바꾸면 칸 옆에 인증코드 발송 버튼이 생기고(회원가입과 같은 흐름), 인증이 끝나면 버튼 자리에 확인 표시 */}
            <div style={{ display: "flex", gap: 8 }}>
              <input
                id="profile-email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => {
                  setForm({ ...form, email: e.target.value });
                  verification.onEmailChange(e.target.value);
                }}
                required
                maxLength={100}
                style={{ ...inputStyle, flex: 1, minWidth: 0 }}
              />
              {emailChanged &&
                (verification.emailVerified ? (
                  <span role="status" aria-label="이메일 인증 완료" style={{ ...verifyButtonStyle, backgroundColor: "transparent", color: "var(--color-success)", border: "1px solid currentColor", cursor: "default" }}>
                    인증 완료
                  </span>
                ) : (
                  <button type="button" onClick={() => void verification.sendCode()} disabled={!verification.canSend} style={{ ...verifyButtonStyle, opacity: verification.canSend ? 1 : 0.5 }}>
                    {verification.sendingCode ? <LogoLoader inline label="발송 중" /> : verification.codeSent ? (verification.resendSecondsLeft > 0 ? `재발송 ${verification.resendSecondsLeft}초` : "재발송") : "인증코드 발송"}
                  </button>
                ))}
            </div>
            {emailChanged && !verification.codeSent && !verification.emailVerified && (
              <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--color-text-muted)" }}>바뀐 이메일은 인증을 거쳐야 저장됩니다.</p>
            )}
            {emailChanged && verification.emailNotice && !verification.emailVerified && (
              <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--color-text-muted)", whiteSpace: "pre-line" }}>{verification.emailNotice}</p>
            )}
            {emailChanged && verification.codeSent && !verification.emailVerified && (
              <div style={{ marginTop: 8 }}>
                <label htmlFor="profile-emailCode" style={{ display: "block", marginBottom: 4, fontSize: 12, fontWeight: 600, color: "var(--color-text-muted)" }}>
                  인증코드{" "}
                  {verification.codeExpired ? (
                    <span style={{ color: "var(--color-danger)", fontWeight: 400 }}>· 만료됨, 다시 발송해주세요</span>
                  ) : (
                    <span style={{ fontWeight: 400 }}>· 남은 시간 {formatCountdown(verification.codeSecondsLeft)}</span>
                  )}
                </label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    id="profile-emailCode"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={verification.code}
                    onChange={(e) => verification.setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    onKeyDown={(e) => {
                      // 코드 칸에서 Enter 는 저장이 아니라 코드 확인
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void verification.verifyCode();
                      }
                    }}
                    placeholder="6자리 숫자"
                    maxLength={6}
                    disabled={verification.codeExpired}
                    style={{ ...inputStyle, flex: 1, minWidth: 0, letterSpacing: 4 }}
                  />
                  <button
                    type="button"
                    onClick={() => void verification.verifyCode()}
                    disabled={verification.code.length !== 6 || verification.verifying || verification.codeExpired}
                    style={{ ...verifyButtonStyle, opacity: verification.code.length !== 6 || verification.verifying || verification.codeExpired ? 0.5 : 1 }}
                  >
                    {verification.verifying ? <LogoLoader inline label="확인 중" /> : "확인"}
                  </button>
                </div>
              </div>
            )}
            {emailChanged && verification.emailError && <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--color-danger)" }}>{verification.emailError}</p>}
          </div>

          {emailChanged && (
            <>
              <label htmlFor="profile-emailPassword" style={{ color: "var(--color-text-muted)" }}>현재 비밀번호</label>
              <PasswordInput
                id="profile-emailPassword"
                value={emailPassword}
                onChange={(e) => setEmailPassword(e.target.value)}
                autoComplete="current-password"
                aria-describedby="profile-emailPassword-hint"
                style={inputStyle}
              />
              <p id="profile-emailPassword-hint" style={{ gridColumn: "2 / -1", margin: "-4px 0 0", fontSize: 12, color: "var(--color-text-muted)" }}>
                이메일을 바꾸려면 현재 비밀번호를 한 번 더 입력해주세요. 바뀌면 이전 주소로 알림이 갑니다.
              </p>
            </>
          )}

          <label htmlFor="profile-phone" style={{ color: "var(--color-text-muted)" }}>연락처</label>
          <input id="profile-phone" type="tel" autoComplete="tel" value={form.phoneNumber} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} required maxLength={20} placeholder="010-0000-0000" style={inputStyle} />

          {error && <p style={{ gridColumn: "1 / -1", margin: 0, fontSize: 13, color: "var(--color-danger)" }}>{error}</p>}

          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
            <button type="button" onClick={() => setEditing(false)} disabled={saving} style={secondaryButtonStyle}>
              취소
            </button>
            <button type="submit" disabled={saving} style={{ ...primaryButtonStyle, opacity: saving ? 0.7 : 1 }}>
              {saving ? <LogoLoader inline label="저장 중" /> : "저장"}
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
              {submitting ? <LogoLoader inline label="변경 중" /> : "비밀번호 변경"}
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
  // 인트라넷(/intranet/mypage)에서 열면 고객용 항목(My 문의·요금제)은 보여주지 않는다
  const { pathname } = useLocation();
  const intranet = isIntranetPath(pathname);

  async function handleLogout() {
    await logout();
    navigate("/");
  }

  async function handlePasswordChanged() {
    // 서버가 리프레시 쿠키를 이미 지웠으므로 클라이언트 상태만 정리하고 로그인으로 보낸다.
    await logout();
    navigate("/login", { replace: true });
  }

  async function handleWithdrawn() {
    // 계정이 지워졌다. 클라이언트 상태를 정리하고 첫 화면으로
    await logout();
    navigate("/", { replace: true });
  }

  return (
    <div>
      <Header />
      {/* 푸터와 같은 가로 폭(1080px + 좌우 24px 여백) */}
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "40px 24px" }}>
        <div style={{ marginBottom: 24 }}>
          {/* 제목과 로그아웃 버튼을 같은 줄에 두고 세로 중앙을 맞춘다. 설명 문구는 그 아래 줄. */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 4 }}>
            <h1 style={{ margin: 0 }}>마이페이지</h1>
          {user && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0, marginTop: 12 }}>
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
            <ProfileCard user={user} onSaved={refreshUser} onWithdrawn={handleWithdrawn} showPlan={!intranet} />
            <PasswordCard onChanged={handlePasswordChanged} />
            {/* 고객 계정의 구독 결제·환불 내역 (직원·관리자는 구독하지 않는다) */}
            {!intranet && isCustomer(user) && <PaymentHistoryCard />}

            {!intranet && (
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
            )}
          </>
        )}
      </div>
    </div>
  );
}
