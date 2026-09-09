import { useEffect, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { apiJson } from "../api/client";
import { isMember } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";

type PlanId = "free" | "lite" | "pro" | "super";

interface Plan {
  id: PlanId;
  name: string;
  price: number;
  tagline: string;
  features: string[];
  highlighted?: boolean;
}

const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free 플랜",
    price: 0,
    tagline: "가볍게 시작해보는 무료 플랜",
    features: ["실시간 데이터 분석 (기본)", "자연어 질의응답 월 10회", "자동 리포트 월 1회", "커뮤니티 지원"],
  },
  {
    id: "lite",
    name: "Lite 플랜",
    price: 9900,
    tagline: "개인 사용자를 위한 합리적인 선택",
    features: ["실시간 데이터 분석", "자연어 질의응답 월 100회", "자동 리포트 주 1회", "이메일 지원"],
  },
  {
    id: "pro",
    name: "PRO 플랜",
    price: 29900,
    tagline: "팀과 함께 쓰는 가장 인기 있는 플랜",
    features: ["실시간 데이터 분석", "자연어 질의응답 무제한", "맞춤형 자동 리포트 매일", "API 연동", "팀 협업 (최대 5명)"],
    highlighted: true,
  },
  {
    id: "super",
    name: "SUPER 플랜",
    price: 149000,
    tagline: "조직 전체를 위한 최상위 플랜",
    features: ["PRO 플랜의 모든 기능", "팀 인원 무제한", "보안 & 권한 관리", "전담 매니저 지원", "99.9% 가동률 SLA"],
  },
];

const buttonBase: CSSProperties = {
  display: "block",
  width: "100%",
  padding: "12px",
  fontSize: 15,
  fontWeight: 600,
  borderRadius: 8,
  textDecoration: "none",
  textAlign: "center",
  boxSizing: "border-box",
  border: "none",
  cursor: "pointer",
};

const primaryButton: CSSProperties = {
  ...buttonBase,
  color: "var(--color-primary-text)",
  backgroundColor: "var(--color-primary)",
};

const secondaryButton: CSSProperties = {
  ...buttonBase,
  color: "var(--color-text)",
  backgroundColor: "var(--color-button-bg)",
  border: "1px solid var(--color-border)",
};

const disabledButton: CSSProperties = {
  ...secondaryButton,
  color: "var(--color-text-muted)",
  cursor: "default",
};

function formatPrice(price: number) {
  return price === 0 ? "무료" : `${price.toLocaleString("ko-KR")}원`;
}

type Billing = "monthly" | "yearly";
const YEARLY_DISCOUNT = 0.15;
// 연간 전환 타임라인: 줄 긋기(STRIKE) → 원래 가격 축소·회색 전환(LIFT) → 할인가 카운트업(COUNT_UP)
const STRIKE_MS = 350;
const LIFT_MS = 300;
const COUNT_UP_MS = 700;
const NEW_PRICE_DELAY_MS = STRIKE_MS + LIFT_MS;

// 0에서 target까지 숫자가 올라가는 표시. 연간 모드에서만 마운트되므로 전환할 때마다 처음부터 재생된다.
function CountUpPrice({ target, delay }: { target: number; delay: number }) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / COUNT_UP_MS));
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, delay]);

  return <>{value.toLocaleString("ko-KR")}원</>;
}

// 연간 결제 시 월 환산가. 15% 할인 뒤 100원 단위로 반올림해 보기 좋은 금액으로 맞춘다.
function monthlyPriceFor(plan: Plan, billing: Billing) {
  if (billing === "monthly" || plan.price === 0) return plan.price;
  return Math.round((plan.price * (1 - YEARLY_DISCOUNT)) / 100) * 100;
}

// 두 버튼은 같은 너비로 두고, 뒤에 깔린 파란 pill(아래 thumb) 하나가 좌우로 미끄러지며 선택을 표시한다.
const billingToggleButton = (active: boolean): CSSProperties => ({
  position: "relative",
  zIndex: 1,
  flex: "1 1 0",
  padding: "8px 14px",
  fontSize: 14,
  fontWeight: 600,
  borderRadius: 999,
  border: "none",
  cursor: "pointer",
  color: active ? "var(--color-primary-text)" : "var(--color-text-muted)",
  backgroundColor: "transparent",
  transition: "color 0.25s ease",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  whiteSpace: "nowrap",
});

export function PricingPage() {
  const { user, refreshUser } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [billing, setBilling] = useState<Billing>(() => (user?.billingCycle === "YEARLY" ? "yearly" : "monthly"));

  const member = !!user && isMember(user);
  const subscribed = !!user?.subscribed;
  const currentPlan: PlanId = user ? (user.plan.toLowerCase() as PlanId) : "free";
  const currentBilling: Billing = user?.billingCycle === "YEARLY" ? "yearly" : "monthly";

  async function changeSubscription(plan: PlanId) {
    if (!user) return;
    setError(null);
    setSubmitting(true);
    try {
      if (plan === "free") {
        await apiJson<void>("/users/me/unsubscribe", { method: "POST" });
      } else {
        await apiJson<void>("/users/me/subscribe", {
          method: "POST",
          body: JSON.stringify({ plan: plan.toUpperCase(), billingCycle: billing === "yearly" ? "YEARLY" : "MONTHLY" }),
        });
      }
      await refreshUser();
    } catch {
      setError("처리에 실패했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setSubmitting(false);
    }
  }

  function renderAction(plan: Plan) {
    if (!user) {
      return (
        <Link to="/signup" style={plan.highlighted ? primaryButton : secondaryButton}>
          {plan.id === "free" ? "무료로 시작하기" : "회원가입하고 시작하기"}
        </Link>
      );
    }
    if (!member) {
      return <div style={disabledButton}>모든 기능 이용 가능</div>;
    }
    if (plan.id === currentPlan) {
      if (plan.id === "free") {
        return <div style={disabledButton}>현재 플랜</div>;
      }
      // 같은 플랜이라도 토글로 다른 결제 주기를 골랐으면 주기 변경 버튼으로 바뀐다.
      if (billing !== currentBilling) {
        return (
          <button type="button" onClick={() => changeSubscription(plan.id)} disabled={submitting} style={{ ...primaryButton, opacity: submitting ? 0.7 : 1 }}>
            {submitting ? "처리 중..." : billing === "yearly" ? "연간 결제로 변경" : "월간 결제로 변경"}
          </button>
        );
      }
      return (
        <button type="button" onClick={() => changeSubscription("free")} disabled={submitting} style={{ ...secondaryButton, opacity: submitting ? 0.7 : 1 }}>
          {submitting ? "처리 중..." : "구독 해지하기"}
        </button>
      );
    }
    if (plan.id === "free") {
      return <div style={disabledButton}>구독 해지 시 전환</div>;
    }
    return (
      <button type="button" onClick={() => changeSubscription(plan.id)} disabled={submitting} style={{ ...(plan.highlighted ? primaryButton : secondaryButton), opacity: submitting ? 0.7 : 1 }}>
        {submitting ? "처리 중..." : subscribed ? "이 플랜으로 변경" : "구독하기"}
      </button>
    );
  }

  return (
    <div>
      <Header />
      <div style={{ minHeight: "70vh", display: "flex", flexDirection: "column", alignItems: "center", padding: "56px 16px" }}>
        <h1 style={{ margin: "0 0 8px", fontSize: 32 }}>요금제</h1>
        <p style={{ margin: "0 0 28px", fontSize: 15, color: "var(--color-text-muted)", textAlign: "center" }}>
          사용 규모에 맞는 플랜을 선택하세요. 언제든 변경할 수 있습니다.
        </p>

        <div
          role="group"
          aria-label="결제 주기"
          style={{
            position: "relative",
            display: "flex",
            width: 320,
            maxWidth: "100%",
            padding: 4,
            marginBottom: 36,
            backgroundColor: "var(--color-button-bg)",
            border: "1px solid var(--color-border)",
            borderRadius: 999,
            boxSizing: "border-box",
          }}
        >
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              top: 4,
              bottom: 4,
              left: 4,
              width: "calc(50% - 4px)",
              borderRadius: 999,
              backgroundColor: "var(--color-primary)",
              transform: billing === "yearly" ? "translateX(100%)" : "translateX(0)",
              transition: "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
            }}
          />
          <button type="button" onClick={() => setBilling("monthly")} style={billingToggleButton(billing === "monthly")}>
            월간 결제
          </button>
          <button type="button" onClick={() => setBilling("yearly")} style={billingToggleButton(billing === "yearly")}>
            연간 결제
            <span
              style={{
                padding: "2px 8px",
                fontSize: 11,
                fontWeight: 700,
                borderRadius: 999,
                color: billing === "yearly" ? "var(--color-primary)" : "var(--color-primary-text)",
                backgroundColor: billing === "yearly" ? "var(--color-primary-text)" : "var(--color-primary)",
              }}
            >
              15% 할인
            </span>
          </button>
        </div>

        <div
          style={{
            width: "100%",
            maxWidth: 1120,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 20,
            alignItems: "stretch",
          }}
        >
          {PLANS.map((plan) => {
            const isCurrent = member && plan.id === currentPlan;
            return (
              <div
                key={plan.id}
                className="pricing-card"
                style={{
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  padding: "36px 24px",
                  backgroundColor: "var(--color-surface)",
                  transition: "background-color 0.2s ease, transform 0.2s ease",
                  border: plan.highlighted || isCurrent ? "2px solid var(--color-primary)" : "1px solid var(--color-border)",
                  borderRadius: 16,
                  boxShadow: plan.highlighted ? "0 16px 40px rgba(59, 130, 246, 0.15)" : "0 12px 32px rgba(0, 0, 0, 0.06)",
                }}
              >
                {(plan.highlighted || isCurrent) && (
                  <span
                    style={{
                      position: "absolute",
                      top: -12,
                      left: "50%",
                      transform: "translateX(-50%)",
                      padding: "4px 12px",
                      fontSize: 12,
                      fontWeight: 700,
                      color: "var(--color-primary-text)",
                      backgroundColor: "var(--color-primary)",
                      borderRadius: 999,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {isCurrent ? (plan.id === "free" ? "이용 중" : `이용 중 · ${currentBilling === "yearly" ? "연간" : "월간"}`) : "가장 인기"}
                  </span>
                )}

                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--color-primary)", marginBottom: 6 }}>{plan.name}</div>
                {/* 아래 여백 24px는 연간 전환 때 줄 그어진 원래 가격이 올라와 자리 잡는 공간이다 */}
                <div style={{ fontSize: 13, color: "var(--color-text-muted)", marginBottom: 24, minHeight: 36 }}>{plan.tagline}</div>
                {billing === "yearly" && plan.price > 0 ? (
                  <div style={{ position: "relative", height: 40 }}>
                    {/* 1) 원래 가격이 제자리(원래 크기)에서 줄이 그어지고, 2) 작아지며 가격 칸 위 여백으로 올라가 회색이 된다.
                        절대 배치라 가격 칸 높이(40px)는 월간과 같아 카드 크기가 변하지 않는다. */}
                    <span
                      style={{
                        position: "absolute",
                        left: 0,
                        bottom: 0,
                        display: "inline-block",
                        whiteSpace: "nowrap",
                        transformOrigin: "left bottom",
                        fontSize: 32,
                        fontWeight: 800,
                        lineHeight: 1.2,
                        color: "var(--color-text)",
                        animation: `pricing-old-price ${LIFT_MS}ms ease-in-out ${STRIKE_MS}ms both`,
                      }}
                    >
                      {formatPrice(plan.price)}
                      <span
                        aria-hidden="true"
                        style={{
                          position: "absolute",
                          left: 0,
                          right: 0,
                          top: "55%",
                          height: 2,
                          backgroundColor: "currentColor",
                          transformOrigin: "left center",
                          animation: `pricing-strike ${STRIKE_MS}ms ease-out both`,
                        }}
                      />
                    </span>
                    {/* 3) 원래 가격이 있던 자리에서 할인가가 0부터 올라가며 나타난다 */}
                    <span
                      style={{
                        position: "absolute",
                        left: 0,
                        bottom: 0,
                        whiteSpace: "nowrap",
                        fontSize: 32,
                        fontWeight: 800,
                        lineHeight: 1.2,
                        color: "var(--color-text)",
                        animation: `pricing-fade-up 0.3s ease-out ${NEW_PRICE_DELAY_MS}ms both`,
                      }}
                    >
                      <CountUpPrice target={monthlyPriceFor(plan, billing)} delay={NEW_PRICE_DELAY_MS} />
                      <span style={{ fontSize: 14, fontWeight: 500, color: "var(--color-text-muted)" }}> / 월</span>
                    </span>
                  </div>
                ) : (
                  <div style={{ height: 40, display: "flex", alignItems: "flex-end", fontSize: 32, fontWeight: 800, lineHeight: 1.2, color: "var(--color-text)" }}>
                    <span style={{ whiteSpace: "nowrap" }}>
                      {formatPrice(plan.price)}
                      {plan.price > 0 && <span style={{ fontSize: 14, fontWeight: 500, color: "var(--color-text-muted)" }}> / 월</span>}
                    </span>
                  </div>
                )}
                {/* 월간/연간 문구 길이가 달라도(두 줄로 접혀도) 카드 높이가 변하지 않도록 두 줄 높이로 고정한다.
                    Free 카드도 같은 높이의 빈 칸을 두어 네 장의 높이를 맞춘다. */}
                <div style={{ marginTop: 6, fontSize: 12, lineHeight: "18px", height: 36, overflow: "hidden", color: "var(--color-text-muted)" }}>
                  {plan.price > 0 && (
                    billing === "yearly" ? (
                      <span style={{ display: "inline-block", wordBreak: "keep-all", animation: `pricing-fade-up 0.3s ease-out ${NEW_PRICE_DELAY_MS + COUNT_UP_MS}ms both` }}>
                        {/* 각 구절은 통째로 유지하고 가운데 구분점에서만 줄이 바뀌게 한다 */}
                        <span style={{ whiteSpace: "nowrap" }}>연 {formatPrice(monthlyPriceFor(plan, billing) * 12)} 결제</span>
                        <span> · </span>
                        <span style={{ whiteSpace: "nowrap" }}>연 {formatPrice((plan.price - monthlyPriceFor(plan, billing)) * 12)} 절약</span>
                      </span>
                    ) : (
                      "연간 결제 시 15% 할인"
                    )
                  )}
                </div>

                <ul
                  style={{
                    listStyle: "none",
                    padding: 0,
                    margin: "24px 0 28px",
                    fontSize: 14,
                    color: "var(--color-text)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    flexGrow: 1,
                  }}
                >
                  {plan.features.map((feature) => (
                    <li key={feature}>✓ {feature}</li>
                  ))}
                </ul>

                {renderAction(plan)}
              </div>
            );
          })}
        </div>

        {error && <p style={{ color: "var(--color-danger)", fontSize: 13, margin: "16px 0 0" }}>{error}</p>}
        {user && !member && (
          <p style={{ marginTop: 20, fontSize: 13, color: "var(--color-text-muted)" }}>
            사원/관리자 계정은 별도 구독 없이 모든 기능을 이용할 수 있습니다.
          </p>
        )}
        <p style={{ marginTop: 24, fontSize: 12, color: "var(--color-text-muted)" }}>
          * 데모용 구독 기능으로, 실제 결제는 이루어지지 않습니다.
        </p>
      </div>
    </div>
  );
}
