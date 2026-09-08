import { useEffect, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { apiJson } from "../api/client";
import type { InquiryStatus, InquirySummary } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import inquiriesBackground from "../image/inquiries_background.png";

const STATUS_LABEL: Record<InquiryStatus, string> = {
  PENDING: "대기중",
  IN_PROGRESS: "처리중",
  COMPLETED: "완료",
};

const STATUS_COLOR: Record<InquiryStatus, string> = {
  PENDING: "var(--color-danger)",
  IN_PROGRESS: "var(--color-primary)",
  COMPLETED: "var(--color-text-muted)",
};

const cardStyle: CSSProperties = {
  display: "block",
  padding: "18px 20px",
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 12,
};

export function InquiryMainPage() {
  const { loading: authLoading, user } = useAuth();
  const [assigned, setAssigned] = useState<InquirySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // 담당 문의는 로그인한 내부 직원에게만 배정되는 개념이라, 로그인 전에는 조회하지 않는다.
    if (authLoading || !user) return;
    apiJson<InquirySummary[]>("/inquiries/my")
      .then(setAssigned)
      .catch(() => setError("내게 배정된 문의를 불러오지 못했습니다."));
  }, [authLoading, user]);

  return (
    <div>
      <Header />
      <div style={{ position: "relative", minHeight: "calc(100vh - 73px)", overflow: "hidden" }}>
        {/* 배경 사진에 천천히 확대/이동하는 Ken Burns 효과를 줘서 정적으로 안 보이게 한다 (index.css 참고) */}
        <img
          src={inquiriesBackground}
          alt=""
          className="inquiries-bg-image"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 0 }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(180deg, rgba(15, 23, 42, 0.62), rgba(15, 23, 42, 0.42))",
            zIndex: 1,
          }}
        />
      <div style={{ position: "relative", zIndex: 2, maxWidth: 720, margin: "0 auto", padding: "40px 24px" }}>
        <div
          className="inquiries-fade-up"
          style={{
            ...cardStyle,
            textAlign: "center",
            padding: "48px 24px",
            marginBottom: 32,
          }}
        >
          <h1 style={{ margin: "0 0 8px" }}>문의</h1>
          <p style={{ margin: "0 0 24px", fontSize: 14, color: "var(--color-text-muted)" }}>
            궁금한 점이나 요청 사항을 남겨주시면 담당자가 확인 후 답변드립니다.
          </p>
          <Link
            to="/inquiries/new"
            style={{
              display: "inline-block",
              padding: "10px 24px",
              fontSize: 14,
              fontWeight: 600,
              color: "var(--color-primary-text)",
              backgroundColor: "var(--color-primary)",
              borderRadius: 8,
              textDecoration: "none",
            }}
          >
            문의하기
          </Link>
        </div>

        {user && (
          <div className="inquiries-fade-up" style={{ animationDelay: "0.15s" }}>
            <h2 style={{ margin: "0 0 4px", fontSize: 18, color: "#ffffff", textShadow: "0 1px 4px rgba(0, 0, 0, 0.4)" }}>
              내게 배정된 문의
            </h2>
            <p style={{ margin: "0 0 16px", fontSize: 13, color: "rgba(255, 255, 255, 0.8)" }}>
              담당자로 배정된 문의만 표시됩니다.
            </p>

            {error && <p style={{ color: "#fca5a5" }}>{error}</p>}
            {assigned === null && !error && <p style={{ color: "rgba(255, 255, 255, 0.8)" }}>불러오는 중...</p>}

            {assigned !== null && assigned.length === 0 && (
              <div
                style={{
                  padding: "48px 0",
                  textAlign: "center",
                  color: "rgba(255, 255, 255, 0.8)",
                  border: "1px dashed rgba(255, 255, 255, 0.4)",
                  borderRadius: 12,
                }}
              >
                배정된 문의가 없습니다.
              </div>
            )}

            {assigned !== null && assigned.length > 0 && (
              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
                {assigned.map((inquiry) => (
                  <li key={inquiry.id} style={cardStyle}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: 15 }}>{inquiry.subject}</strong>
                      <span style={{ fontSize: 12, fontWeight: 700, color: STATUS_COLOR[inquiry.status] }}>
                        {STATUS_LABEL[inquiry.status]}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: 8 }}>
                      {inquiry.inquirerName} · {new Date(inquiry.createdAt).toLocaleDateString()}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
