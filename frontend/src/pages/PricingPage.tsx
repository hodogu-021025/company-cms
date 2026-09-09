import { useState, type CSSProperties } from "react";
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
    price: 79900,
    tagline: "조직 전체를 위한 최상위 플랜",
    features: ["PRO 플랜의 모든 기능", "팀 인원 무제한", "보안 & 권한 관리", "전담 매니저 지원", "99.9% 가동률 SLA"],
  },
];

// 백엔드의 구독 상태는 on/off 하나뿐이라, 어느 유료 플랜을 골랐는지는 데모용으로 브라우저에만 기억한다.
const SELECTED_PLAN_KEY = "selectedPlan";

function readSelectedPlan(): PlanId {
  try {
    const stored = localStorage.getItem(SELECTED_PLAN_KEY);
    return stored === "lite" || stored === "super" ? stored : "pro";
  } catch {
    return "pro";
  }
}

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

export function PricingPage() {
  const { user, refreshUser } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<PlanId>(readSelectedPlan);

  const member = !!user && isMember(user);
  const subscribed = !!user?.subscribed;
  const currentPlan: PlanId = subscribed ? selectedPlan : "free";

  async function changeSubscription(plan: PlanId) {
    if (!user) return;
    setError(null);
    setSubmitting(true);
    try {
      if (plan === "free") {
        await apiJson<void>("/users/me/unsubscribe", { method: "POST" });
      } else {
        if (!subscribed) {
          await apiJson<void>("/users/me/subscribe", { method: "POST" });
        }
        localStorage.setItem(SELECTED_PLAN_KEY, plan);
        setSelectedPlan(plan);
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
      return plan.id === "free" ? (
        <div style={disabledButton}>현재 플랜</div>
      ) : (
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
        <p style={{ margin: "0 0 40px", fontSize: 15, color: "var(--color-text-muted)", textAlign: "center" }}>
          사용 규모에 맞는 플랜을 선택하세요. 언제든 변경할 수 있습니다.
        </p>

        <div
          style={{
            width: "100%",
            maxWidth: 1120,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 20,
            alignItems: "stretch",
          }}
        >
          {PLANS.map((plan) => {
            const isCurrent = member && plan.id === currentPlan;
            return (
              <div
                key={plan.id}
                style={{
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  padding: "36px 28px",
                  backgroundColor: "var(--color-surface)",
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
                    {isCurrent ? "이용 중" : "가장 인기"}
                  </span>
                )}

                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--color-primary)", marginBottom: 6 }}>{plan.name}</div>
                <div style={{ fontSize: 13, color: "var(--color-text-muted)", marginBottom: 16, minHeight: 36 }}>{plan.tagline}</div>
                <div style={{ fontSize: 32, fontWeight: 800, color: "var(--color-text)" }}>
                  {formatPrice(plan.price)}
                  {plan.price > 0 && <span style={{ fontSize: 14, fontWeight: 500, color: "var(--color-text-muted)" }}> / 월</span>}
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
