import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { apiJson } from "../api/client";
import { isMember } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";

const cardStyle: CSSProperties = {
  width: "100%",
  maxWidth: 360,
  padding: "40px 32px",
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 16,
  boxShadow: "0 12px 32px rgba(0, 0, 0, 0.08)",
  textAlign: "center",
};

const featureListStyle: CSSProperties = {
  listStyle: "none",
  padding: 0,
  margin: "24px 0 32px",
  textAlign: "left",
  fontSize: 14,
  color: "var(--color-text)",
  display: "flex",
  flexDirection: "column",
  gap: 10,
};

export function PricingPage() {
  const { user, refreshUser } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggleSubscription() {
    if (!user) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiJson<void>(user.subscribed ? "/users/me/unsubscribe" : "/users/me/subscribe", { method: "POST" });
      await refreshUser();
    } catch {
      setError("처리에 실패했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <Header />
      <div
        style={{
          minHeight: "70vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: "56px 16px",
        }}
      >
        <h1 style={{ margin: "0 0 8px", fontSize: 32 }}>요금제</h1>
        <p style={{ margin: "0 0 40px", fontSize: 15, color: "var(--color-text-muted)" }}>
          하나의 플랜으로 모든 AI 기능을 이용하세요.
        </p>

        <div style={cardStyle}>
          <div style={{ fontSize: 14, fontWeight: 600, color: "var(--color-primary)", marginBottom: 8 }}>
            PRO 플랜
          </div>
          <div style={{ fontSize: 36, fontWeight: 800, color: "var(--color-text)" }}>
            29,900원
            <span style={{ fontSize: 14, fontWeight: 500, color: "var(--color-text-muted)" }}> / 월</span>
          </div>

          <ul style={featureListStyle}>
            <li>✓ 실시간 데이터 분석</li>
            <li>✓ 맞춤형 자동 리포트</li>
            <li>✓ 자연어 질의응답</li>
            <li>✓ API 연동</li>
            <li>✓ 팀 협업 기능</li>
          </ul>

          {!user && (
            <Link
              to="/signup"
              style={{
                display: "block",
                width: "100%",
                padding: "12px",
                fontSize: 15,
                fontWeight: 600,
                color: "var(--color-primary-text)",
                backgroundColor: "var(--color-primary)",
                borderRadius: 8,
                textDecoration: "none",
                boxSizing: "border-box",
              }}
            >
              회원가입하고 시작하기
            </Link>
          )}

          {user && !isMember(user) && (
            <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-muted)" }}>
              사원/관리자 계정은 별도 구독 없이 모든 기능을 이용할 수 있습니다.
            </p>
          )}

          {user && isMember(user) && (
            <button
              type="button"
              onClick={toggleSubscription}
              disabled={submitting}
              style={{
                width: "100%",
                padding: "12px",
                fontSize: 15,
                fontWeight: 600,
                color: user.subscribed ? "var(--color-text)" : "var(--color-primary-text)",
                backgroundColor: user.subscribed ? "var(--color-button-bg)" : "var(--color-primary)",
                border: user.subscribed ? "1px solid var(--color-border)" : "none",
                borderRadius: 8,
                cursor: submitting ? "default" : "pointer",
                opacity: submitting ? 0.7 : 1,
                boxSizing: "border-box",
              }}
            >
              {submitting ? "처리 중..." : user.subscribed ? "구독 해지하기" : "구독하기"}
            </button>
          )}

          {error && <p style={{ color: "var(--color-danger)", fontSize: 13, margin: "12px 0 0" }}>{error}</p>}
        </div>

        <p style={{ marginTop: 24, fontSize: 12, color: "var(--color-text-muted)" }}>
          * 데모용 구독 기능으로, 실제 결제는 이루어지지 않습니다.
        </p>
      </div>
    </div>
  );
}
