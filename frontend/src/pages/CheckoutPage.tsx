import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError } from "../api/client";
import {
  METHOD_LABELS,
  TEST_CARDS,
  isTestCardNumber,
  checkout,
  detectBrand,
  expiryProblem,
  fetchQuote,
  formatCardNumber,
  formatExpiry,
  formatWon,
  type PaymentMethod,
  type Quote,
} from "../api/billing";
import { isCustomer, type BillingCycle, type SubscriptionPlan } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { ErrorRetry } from "../components/ErrorRetry";
import { Header } from "../components/Header";
import { LineIcon } from "../components/LineIcon";
import { LogoLoader } from "../components/LogoLoader";
import { planById, type PlanId } from "../data/plans";
import { formatDate } from "../lib/format";
import { inputStyle, labelStyle, panelCardStyle } from "../styles/shared";

const PAID_PLANS: PlanId[] = ["lite", "pro", "super"];
const METHODS: PaymentMethod[] = ["CARD", "KAKAOPAY", "TOSSPAY"];
type EasyPay = Exclude<PaymentMethod, "CARD">;

// 간편결제 구분 색. 각 회사의 로고 그림은 쓰지 않고 이름과 대표 색으로만 구분한다 (모의 결제)
const EASY_PAY: Record<EasyPay, { bg: string; fg: string; mark: string }> = {
  KAKAOPAY: { bg: "#FEE500", fg: "#191919", mark: "kakao pay" },
  TOSSPAY: { bg: "#0064FF", fg: "#FFFFFF", mark: "toss pay" },
};

// 모의 결제창: 요금제에서 고른 플랜·주기를 테스트 카드나 간편결제(모의 승인)로 결제한다.
// 금액·환불액은 서버가 계산한 견적을 그대로 보여 주고, 결제하면 영수증으로 간다
export function CheckoutPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const planId = (params.get("plan") ?? "") as PlanId;
  const cycle: BillingCycle = params.get("billing") === "yearly" ? "YEARLY" : "MONTHLY";
  const valid = PAID_PLANS.includes(planId);
  const apiPlan = planId.toUpperCase() as SubscriptionPlan;

  const [quote, setQuote] = useState<Quote | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("CARD");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [holderName, setHolderName] = useState(user?.fullName ?? "");
  const [agreed, setAgreed] = useState(false);
  // 간편결제 모의 승인 창을 띄운 수단
  const [approving, setApproving] = useState<EasyPay | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // 승인 창이 닫히면 포커스를 결제하기 버튼으로 돌려준다. 창이 열리는 순간 뒤 화면이 막히며(inert) 브라우저가 버튼의 포커스를
  // 바로 빼 버려서, 창이 "누가 열었는지"를 기억하는 방식으로는 돌려줄 수 없었다
  const payButtonRef = useRef<HTMLButtonElement>(null);
  const wasApproving = useRef(false);
  useEffect(() => {
    if (approving === null && wasApproving.current) payButtonRef.current?.focus();
    wasApproving.current = approving !== null;
  }, [approving]);
  // 견적(결제 금액)을 못 읽었을 때: 결제 실패 안내와 따로 두고, 권한·없는 플랜(403·404)이 아니면 다시 시도할 수 있게 한다
  const [quoteError, setQuoteError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [quoteAttempt, setQuoteAttempt] = useState(0);

  // 서버(BillingController)와 같은 기준: 직원·팀장·관리자는 회원 권한이 남아 있어도 구독하지 않는다
  const member = !!user && isCustomer(user);
  const samePlan = !!user?.subscribed && user.plan === apiPlan && user.billingCycle === cycle;

  useEffect(() => {
    if (!valid || !member || samePlan) return;
    let cancelled = false;
    setQuoteError(null);
    fetchQuote(apiPlan, cycle)
      .then((q) => !cancelled && setQuote(q))
      .catch((err) => {
        if (cancelled) return;
        const fixed = err instanceof ApiError && (err.status === 403 || err.status === 404);
        setQuoteError({ message: err instanceof ApiError && err.message ? err.message : "결제 금액을 불러오지 못했습니다.", retryable: !fixed });
      });
    return () => {
      cancelled = true;
    };
  }, [valid, member, samePlan, apiPlan, cycle, quoteAttempt]);

  if (!valid) return <Navigate to="/pricing" replace />;

  const plan = planById(planId);
  const cycleLabel = cycle === "YEARLY" ? "연간 결제" : "월간 결제";
  // 16자리를 다 넣었는데 테스트 카드가 아니면 결제 버튼을 막고 칸 아래에 알린다
  const cardComplete = cardNumber.replace(/\D/g, "").length === 16;
  const notTestCard = cardComplete && !isTestCardNumber(cardNumber);
  // 유효기간은 다 넣으면 바로 확인한다 (13월·지난 날짜는 결제 버튼을 막고 칸 아래에 알린다)
  const expiryError = expiryProblem(expiry);
  const cardReady = cardComplete && !notTestCard && expiry.length === 5 && !expiryError && cvc.length === 3 && holderName.trim() !== "";
  const canPay = !submitting && quote !== null && agreed && (method !== "CARD" || cardReady);
  // 연간은 월 정가 × 12 와 실제 결제 금액의 차이가 할인
  const listTotal = cycle === "YEARLY" ? plan.price * 12 : plan.price;
  const discount = quote ? Math.max(0, listTotal - quote.amount) : 0;
  const easy = method === "CARD" ? null : EASY_PAY[method];

  async function pay() {
    // 승인 창이 떠 있는 동안 뒤 화면이 바뀌었을 수도 있으니 결제 직전에 한 번 더 본다
    if (!canPay) return;
    setError(null);
    setSubmitting(true);
    let result: Awaited<ReturnType<typeof checkout>>;
    try {
      result = await checkout(
        method === "CARD"
          ? { plan: apiPlan, billingCycle: cycle, method, cardNumber, expiry, cvc, holderName: holderName.trim() }
          : { plan: apiPlan, billingCycle: cycle, method },
      );
    } catch (err) {
      setError(err instanceof ApiError && err.message ? err.message : "결제에 실패했습니다. 잠시 후 다시 시도해주세요.");
      setSubmitting(false);
      setApproving(null);
      return;
    }
    // 결제는 끝났다. 내 정보(플랜 표시)를 다시 읽다 실패해도 결제 실패로 알리지 않고 영수증으로 간다
    // (예전에는 이 실패가 "결제에 실패했습니다"로 보여, 다시 누르면 "이미 이용 중인 플랜"이 떴다)
    try {
      await refreshUser();
    } catch {
      // 다음 화면 이동·새로고침 때 다시 읽힌다
    }
    navigate(`/mypage/payments/${result.payment.id}`, { replace: true, state: { justPaid: true, refundId: result.refund?.id ?? null } });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!canPay) return;
    // 간편결제는 그 회사 결제창(모의)에서 승인을 한 번 더 받는다
    if (method === "CARD") void pay();
    else setApproving(method);
  }

  return (
    <div>
      {/* 간편결제 승인 창이 떠 있는 동안 뒤 화면은 누르거나 Tab 으로 갈 수 없다 */}
      <div inert={approving !== null ? true : undefined}>
      <Header />
      <div style={{ maxWidth: 1040, margin: "32px auto 56px", padding: "0 16px" }}>
        <Link to="/pricing" style={{ fontSize: 14, color: "var(--color-text-muted)", textDecoration: "none" }}>
          ‹ 요금제로 돌아가기
        </Link>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap", margin: "12px 0 20px" }}>
          <div>
            <h1 style={{ margin: "0 0 4px", fontSize: 28, color: "var(--color-text)" }}>결제하기</h1>
            <p style={{ margin: 0, fontSize: 14, color: "var(--color-text-muted)" }}>결제 수단을 고르고 주문 내용을 확인해 주세요.</p>
          </div>
          <p role="note" style={demoNoteStyle}>
            <LineIcon name="lock" size={14} />
            데모 결제 · 실제 금액은 청구되지 않습니다. 실제 카드 번호는 입력하지 마세요.
          </p>
        </div>

        {!member ? (
          <div style={panelCardStyle}>
            <p style={{ margin: 0, color: "var(--color-text)" }}>사원/관리자 계정은 별도 구독 없이 모든 기능을 이용할 수 있습니다.</p>
          </div>
        ) : samePlan ? (
          <div style={panelCardStyle}>
            <p style={{ margin: "0 0 12px", color: "var(--color-text)" }}>
              이미 {plan.name} · {cycleLabel}를 이용 중입니다.
            </p>
            <Link to="/mypage" style={{ color: "var(--color-primary)", fontWeight: 600 }}>
              마이페이지에서 결제 내역 보기
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} aria-label="결제" className="checkout-grid">
            {/* 왼쪽: 결제 수단 */}
            <section aria-label="결제 수단" style={{ ...panelCardStyle, padding: 24 }}>
              <h2 style={sectionTitle}>결제 수단</h2>
              <MethodPicker method={method} onChange={setMethod} />

              {method === "CARD" ? (
                <>
                  <CardPreview number={cardNumber} holder={holderName} expiry={expiry} />
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 14, marginTop: 20 }}>
                    <Field label="카드 번호" id="card-number" full>
                      <input
                        id="card-number"
                        inputMode="numeric"
                        autoComplete="off"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                        aria-invalid={notTestCard || undefined}
                        aria-describedby={notTestCard ? "card-number-error" : undefined}
                        placeholder="0000 0000 0000 0000"
                        style={{ ...inputStyle, letterSpacing: 1 }}
                      />
                      {notTestCard && (
                        <p id="card-number-error" role="alert" style={{ margin: "6px 0 0", fontSize: 12, color: "var(--color-danger)" }}>
                          데모 결제라 아래 테스트 카드 번호만 사용할 수 있습니다. 실제 카드 번호는 입력하지 마세요.
                        </p>
                      )}
                    </Field>
                    <Field label="유효기간 (MM/YY)" id="card-expiry">
                      <input
                        id="card-expiry"
                        inputMode="numeric"
                        autoComplete="off"
                        value={expiry}
                        onChange={(e) => setExpiry(formatExpiry(e.target.value))}
                        aria-invalid={expiryError ? true : undefined}
                        aria-describedby={expiryError ? "card-expiry-error" : undefined}
                        placeholder="12/30"
                        style={inputStyle}
                      />
                      {expiryError && (
                        <p id="card-expiry-error" role="alert" style={{ margin: "6px 0 0", fontSize: 12, color: "var(--color-danger)" }}>
                          {expiryError}
                        </p>
                      )}
                    </Field>
                    <Field label="CVC" id="card-cvc">
                      <input
                        id="card-cvc"
                        inputMode="numeric"
                        autoComplete="off"
                        value={cvc}
                        onChange={(e) => setCvc(e.target.value.replace(/\D/g, "").slice(0, 3))}
                        placeholder="123"
                        style={inputStyle}
                      />
                    </Field>
                    <Field label="카드 소유자 이름" id="card-holder" full>
                      <input id="card-holder" value={holderName} maxLength={50} onChange={(e) => setHolderName(e.target.value)} style={inputStyle} />
                    </Field>
                  </div>
                  {/* 테스트 카드: 누르면 번호가 채워진다 */}
                  <div aria-label="테스트 카드" style={testCardBoxStyle}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "var(--color-text-muted)", marginBottom: 8 }}>테스트 카드 (누르면 번호가 채워집니다)</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {TEST_CARDS.map((card) => (
                        <button key={card.number} type="button" onClick={() => setCardNumber(card.number)} style={chipStyle}>
                          {card.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div style={easyPayInfoStyle}>
                  <EasyPayMark method={method} />
                  <p style={{ margin: "12px 0 0", fontSize: 14, color: "var(--color-text)", wordBreak: "keep-all" }}>
                    결제하기를 누르면 {METHOD_LABELS[method]} 결제창이 열립니다. 창에서 승인하면 결제가 끝납니다.
                  </p>
                  <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
                    데모용 모의 결제창으로, 실제 {METHOD_LABELS[method]} 앱이나 계정으로 연결되지 않습니다.
                  </p>
                </div>
              )}
            </section>

            {/* 오른쪽: 주문 요약 (넓은 화면에서는 스크롤해도 따라온다) */}
            <aside aria-label="주문 요약" className="checkout-summary" style={{ ...panelCardStyle, padding: 24 }}>
              <h2 style={sectionTitle}>주문 요약</h2>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
                <span style={{ fontSize: 18, fontWeight: 800, color: "var(--color-text)" }}>{plan.name}</span>
                <span style={cycleBadgeStyle}>{cycleLabel}</span>
              </div>
              <p style={{ margin: "0 0 16px", fontSize: 13, color: "var(--color-text-muted)" }}>{plan.tagline}</p>

              {quote === null ? (
                quoteError ? (
                  quoteError.retryable ? (
                    <ErrorRetry message={quoteError.message} onRetry={() => setQuoteAttempt((n) => n + 1)} style={{ margin: "8px 0" }} />
                  ) : (
                    <p role="alert" style={{ margin: "8px 0", fontSize: 14, color: "var(--color-danger)", wordBreak: "keep-all" }}>
                      {quoteError.message}
                    </p>
                  )
                ) : (
                  <LogoLoader size={24} style={{ padding: "16px 0" }} />
                )
              ) : (
                <>
                  {quote.periodStart && quote.periodEnd && <Row label="이용 기간" value={`${formatDate(quote.periodStart)} ~ ${formatDate(quote.periodEnd)}`} />}
                  <Row label="상품 금액" value={formatWon(listTotal)} />
                  {discount > 0 && <Row label="연간 결제 할인" value={`- ${formatWon(discount)}`} accent />}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, padding: "16px 0 4px" }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "var(--color-text)" }}>결제 금액</span>
                    <span style={{ fontSize: 26, fontWeight: 800, color: "var(--color-text)" }}>{formatWon(quote.amount)}</span>
                  </div>
                  {quote.refund > 0 && (
                    <div style={refundBoxStyle}>
                      <Row label="기존 구독 남은 기간 환불" value={`- ${formatWon(quote.refund)}`} accent compact />
                      <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
                        지금 구독의 남은 기간을 일할 계산해 처음 결제한 수단으로 따로 환불하고, 새 플랜은 오늘부터 시작합니다.
                      </p>
                    </div>
                  )}
                  <p style={{ margin: "12px 0 0", fontSize: 12, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
                    이용 기간이 끝나면 같은 결제 수단으로 자동 갱신됩니다. 요금제에서 언제든 해지할 수 있고, 남은 기간은 환불됩니다.
                  </p>
                </>
              )}

              <label style={{ display: "flex", alignItems: "flex-start", gap: 8, margin: "18px 0 14px", fontSize: 13, color: "var(--color-text)", cursor: "pointer" }}>
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ marginTop: 2 }} />
                <span style={{ wordBreak: "keep-all" }}>주문 내용과 자동 갱신 안내를 확인했으며 결제에 동의합니다.</span>
              </label>

              {error && (
                <p role="alert" style={{ margin: "0 0 12px", fontSize: 14, color: "var(--color-danger)", wordBreak: "keep-all" }}>
                  {error}
                </p>
              )}
              <button
                ref={payButtonRef}
                type="submit"
                disabled={!canPay}
                style={{ ...payButtonStyle, ...(easy ? { backgroundColor: easy.bg, color: easy.fg } : {}), opacity: canPay ? 1 : 0.45, cursor: canPay ? "pointer" : "default" }}
              >
                {submitting && !easy ? (
                  <LogoLoader inline label="결제 중" />
                ) : quote ? (
                  `${formatWon(quote.amount)} ${easy ? `${METHOD_LABELS[method]}로 ` : ""}결제하기`
                ) : (
                  "결제하기"
                )}
              </button>
            </aside>
          </form>
        )}
      </div>
      </div>

      {approving && quote && (
        <EasyPayDialog
          method={approving}
          amount={quote.amount}
          planLabel={`${plan.name} · ${cycleLabel}`}
          busy={submitting}
          onApprove={() => void pay()}
          onCancel={() => setApproving(null)}
        />
      )}
    </div>
  );
}

// 결제 수단 라디오 그룹: 고른 칸만 Tab 으로 들어가고, 화살표 키로 옮겨 고른다 (ARIA radio 방식)
function MethodPicker({ method, onChange }: { method: PaymentMethod; onChange: (m: PaymentMethod) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  function onKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    const next = (METHODS.indexOf(method) + step + METHODS.length) % METHODS.length;
    onChange(METHODS[next]);
    refs.current[next]?.focus();
  }
  return (
    <div role="radiogroup" aria-label="결제 수단 선택" onKeyDown={onKeyDown} style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10, marginBottom: 20 }}>
      {METHODS.map((m, i) => (
        <MethodTile
          key={m}
          ref={(el) => {
            refs.current[i] = el;
          }}
          method={m}
          selected={method === m}
          onSelect={() => onChange(m)}
        />
      ))}
    </div>
  );
}

function MethodTile({ method, selected, onSelect, ref }: { method: PaymentMethod; selected: boolean; onSelect: () => void; ref?: (el: HTMLButtonElement | null) => void }) {
  return (
    <button
      ref={ref}
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minHeight: 84,
        padding: "12px 8px",
        borderRadius: 12,
        border: selected ? "2px solid var(--color-primary)" : "1px solid var(--color-border)",
        backgroundColor: selected ? "color-mix(in srgb, var(--color-primary) 7%, var(--color-surface))" : "var(--color-surface)",
        color: "var(--color-text)",
        fontFamily: "inherit",
        cursor: "pointer",
        transition: "border-color 0.15s, background-color 0.15s",
      }}
    >
      {method === "CARD" ? <MiniCard /> : <EasyPayMark method={method} small />}
      <span style={{ fontSize: 13, fontWeight: selected ? 700 : 600 }}>{METHOD_LABELS[method]}</span>
    </button>
  );
}

// 카드 모양 작은 그림 (아이콘 대신 CSS 로 그린다)
function MiniCard() {
  return (
    <span aria-hidden style={{ position: "relative", width: 34, height: 22, borderRadius: 4, background: "linear-gradient(135deg, var(--color-primary), var(--color-accent))" }}>
      <span style={{ position: "absolute", left: 5, top: 6, width: 8, height: 6, borderRadius: 1.5, backgroundColor: "rgba(255,255,255,0.75)" }} />
    </span>
  );
}

// 간편결제 이름표: 대표 색 바탕에 이름 (로고 그림은 쓰지 않는다)
function EasyPayMark({ method, small = false }: { method: EasyPay; small?: boolean }) {
  const colors = EASY_PAY[method];
  return (
    <span
      aria-hidden
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        padding: small ? "3px 8px" : "6px 14px",
        borderRadius: 999,
        backgroundColor: colors.bg,
        color: colors.fg,
        fontSize: small ? 11 : 14,
        fontWeight: 800,
        letterSpacing: -0.2,
        whiteSpace: "nowrap",
      }}
    >
      {colors.mark}
    </span>
  );
}

// 입력 중인 카드 미리보기: 번호·이름·유효기간이 바로 반영된다
function CardPreview({ number, holder, expiry }: { number: string; holder: string; expiry: string }) {
  const brand = detectBrand(number);
  const digits = number.replace(/\D/g, "").padEnd(16, "•");
  const shown = digits.replace(/(.{4})(?=.)/g, "$1 ");
  return (
    <div aria-hidden style={cardPreviewStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ width: 36, height: 26, borderRadius: 5, background: "linear-gradient(135deg, #f5d77a, #c9a640)" }} />
        <span style={{ fontSize: 16, fontWeight: 800, fontStyle: "italic", letterSpacing: 1 }}>{brand ?? "CARD"}</span>
      </div>
      <div style={{ fontSize: 19, letterSpacing: 2, fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{shown}</div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 12 }}>
        <span style={{ minWidth: 0 }}>
          <span style={{ display: "block", opacity: 0.7, fontSize: 10 }}>CARD HOLDER</span>
          <span style={{ display: "block", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{holder.trim() || "이름"}</span>
        </span>
        <span style={{ textAlign: "right", flexShrink: 0 }}>
          <span style={{ display: "block", opacity: 0.7, fontSize: 10 }}>EXPIRES</span>
          <span style={{ fontWeight: 600 }}>{expiry || "MM/YY"}</span>
        </span>
      </div>
    </div>
  );
}

// 간편결제 모의 승인 창 (Esc·바깥 클릭·취소로 닫는다. 승인 중에는 닫지 않는다)
function EasyPayDialog({
  method,
  amount,
  planLabel,
  busy,
  onApprove,
  onCancel,
}: {
  method: EasyPay;
  amount: number;
  planLabel: string;
  busy: boolean;
  onApprove: () => void;
  onCancel: () => void;
}) {
  const colors = EASY_PAY[method];
  const dialogRef = useRef<HTMLDivElement>(null);
  const approveRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);
  // 열리면 "결제 승인"에 포커스를 둔다 (닫히면 결제 화면이 결제하기 버튼으로 돌려준다)
  useEffect(() => {
    approveRef.current?.focus();
  }, []);

  // Tab 이 창 밖(뒤 화면)으로 나가지 않게 처음·끝 버튼 사이에서 돈다
  function trapTab(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Tab" || !dialogRef.current) return;
    const buttons = Array.from(dialogRef.current.querySelectorAll<HTMLButtonElement>("button:not([disabled])"));
    if (buttons.length === 0) {
      e.preventDefault();
      return;
    }
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  // body 에 바로 그린다: 페이지 전환 애니메이션 상자 안에 두면 그 상자의 쌓임 순서에 갇혀,
  // 화면 구석의 문의·챗봇 버튼이 어두운 덮개 위로 올라왔다
  return createPortal(
    <div style={overlayStyle} onClick={() => !busy && onCancel()}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={`${METHOD_LABELS[method]} 결제`} onKeyDown={trapTab} onClick={(e) => e.stopPropagation()} style={dialogStyle}>
        <div style={{ padding: "16px 20px", backgroundColor: colors.bg, color: colors.fg, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 16, fontWeight: 800 }}>{colors.mark}</span>
          <span style={{ fontSize: 11, fontWeight: 700, opacity: 0.8 }}>모의 결제창</span>
        </div>
        <div style={{ padding: 20 }}>
          <div style={{ fontSize: 13, color: "var(--color-text-muted)" }}>STAR · {planLabel}</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: "var(--color-text)", margin: "6px 0 14px" }}>{formatWon(amount)}</div>
          <p style={{ margin: "0 0 18px", fontSize: 12, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
            데모용 모의 결제창입니다. 실제 {METHOD_LABELS[method]}로 연결되지 않고 금액도 청구되지 않습니다.
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={onCancel} disabled={busy} style={{ ...dialogButtonStyle, backgroundColor: "var(--color-button-bg)", color: "var(--color-text)" }}>
              취소
            </button>
            <button ref={approveRef} type="button" onClick={onApprove} disabled={busy} style={{ ...dialogButtonStyle, backgroundColor: colors.bg, color: colors.fg }}>
              {busy ? <LogoLoader inline label="승인 중" /> : "결제 승인"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Field({ label, id, full = false, children }: { label: string; id: string; full?: boolean; children: ReactNode }) {
  return (
    <div style={{ gridColumn: full ? "1 / -1" : undefined, minWidth: 0 }}>
      <label htmlFor={id} style={labelStyle}>
        {label}
      </label>
      {children}
    </div>
  );
}

function Row({ label, value, accent = false, compact = false }: { label: string; value: string; accent?: boolean; compact?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: compact ? 0 : "9px 0", borderBottom: compact ? "none" : "1px solid var(--color-border)", fontSize: 14 }}>
      <span style={{ color: "var(--color-text-muted)" }}>{label}</span>
      <span style={{ color: accent ? "var(--color-danger)" : "var(--color-text)", fontWeight: 600, textAlign: "right" }}>{value}</span>
    </div>
  );
}

const sectionTitle: CSSProperties = { margin: "0 0 16px", fontSize: 16, color: "var(--color-text)" };
const demoNoteStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  margin: 0,
  padding: "8px 12px",
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 600,
  color: "var(--color-warning)",
  backgroundColor: "color-mix(in srgb, var(--color-warning) 10%, transparent)",
  border: "1px solid color-mix(in srgb, var(--color-warning) 35%, transparent)",
};
const cardPreviewStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  justifyContent: "space-between",
  width: "100%",
  maxWidth: 340,
  aspectRatio: "1.586",
  margin: "0 auto",
  padding: 20,
  boxSizing: "border-box",
  borderRadius: 16,
  color: "#ffffff",
  background: "linear-gradient(135deg, #1e3a8a 0%, #2563eb 55%, #7c3aed 100%)",
  boxShadow: "0 14px 30px rgba(37, 99, 235, 0.25)",
};
const testCardBoxStyle: CSSProperties = { marginTop: 18, padding: 14, borderRadius: 10, backgroundColor: "var(--color-button-bg)" };
const easyPayInfoStyle: CSSProperties = { padding: "28px 20px", borderRadius: 12, border: "1px dashed var(--color-border)", textAlign: "center" };
const refundBoxStyle: CSSProperties = { marginTop: 10, padding: 12, borderRadius: 10, backgroundColor: "var(--color-button-bg)" };
const cycleBadgeStyle: CSSProperties = {
  padding: "3px 10px",
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 700,
  color: "var(--color-primary)",
  backgroundColor: "color-mix(in srgb, var(--color-primary) 10%, transparent)",
  whiteSpace: "nowrap",
};
const chipStyle: CSSProperties = {
  padding: "5px 10px",
  fontSize: 12,
  fontWeight: 600,
  borderRadius: 999,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-text)",
  cursor: "pointer",
  fontFamily: "inherit",
};
const payButtonStyle: CSSProperties = {
  display: "block",
  width: "100%",
  padding: 14,
  fontSize: 16,
  fontWeight: 800,
  borderRadius: 10,
  border: "none",
  backgroundColor: "var(--color-primary)",
  color: "var(--color-primary-text)",
  fontFamily: "inherit",
  transition: "opacity 0.15s",
};
const overlayStyle: CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 1000,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 16,
  backgroundColor: "rgba(0, 0, 0, 0.45)",
};
const dialogStyle: CSSProperties = {
  width: "100%",
  maxWidth: 360,
  overflow: "hidden",
  borderRadius: 16,
  backgroundColor: "var(--color-surface)",
  boxShadow: "0 24px 60px rgba(0, 0, 0, 0.3)",
};
const dialogButtonStyle: CSSProperties = {
  flex: 1,
  padding: 12,
  fontSize: 15,
  fontWeight: 700,
  borderRadius: 10,
  border: "none",
  cursor: "pointer",
  fontFamily: "inherit",
};
