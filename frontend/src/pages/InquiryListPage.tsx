import { useEffect, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { apiJson } from "../api/client";
import type { InquiryStatus, InquirySummary } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { InquiryStatusFilter } from "../components/InquiryStatusFilter";

import { LogoLoader } from "../components/LogoLoader";
const STATUS_LABEL: Record<InquiryStatus, string> = {
  PENDING: "대기중",
  COMPLETED: "완료",
};

const STATUS_COLOR: Record<InquiryStatus, string> = {
  PENDING: "var(--color-danger)",
  COMPLETED: "var(--color-text-muted)",
};

const cardStyle: CSSProperties = {
  display: "block",
  padding: "18px 20px",
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 12,
  textDecoration: "none",
};

export function InquiryListPage() {
  const { loading: authLoading } = useAuth();
  const [status, setStatus] = useState<InquiryStatus | null>(null);
  const [inquiries, setInquiries] = useState<InquirySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 로그인 세션 복원이 끝나기 전에 요청을 보내면 accessToken이 아직 없어 비로그인 취급을 받아
  // 직원/본인 문의도 "비공개"로 가려져 내려오므로, 로그인 확인이 끝난 뒤 요청한다.
  useEffect(() => {
    if (authLoading) return;
    const query = status ? `?status=${status}` : "";
    apiJson<InquirySummary[]>(`/inquiries${query}`)
      .then(setInquiries)
      .catch(() => setError("문의 목록을 불러오지 못했습니다."));
  }, [authLoading, status]);

  return (
    <div>
      <Header />
      <div style={{ minHeight: "calc(100vh - 73px)" }}>
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "40px 24px" }}>
        <div
          className="inquiries-fade-up"
          style={{
            ...cardStyle,
            display: "block",
            padding: "30px 24px",
            marginBottom: 32,
            position: "relative",
            zIndex: 2,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 4 }}>
            <h1 style={{ margin: 0, fontSize: 18, color: "var(--color-text)" }}>문의 목록</h1>
            <InquiryStatusFilter status={status} onChange={setStatus} />
          </div>
          <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-muted)" }}>
            등록된 문의 내용을 클릭하면 자세히 볼 수 있습니다.
          </p>
        </div>

        <div className="inquiries-fade-up" style={{ animationDelay: "0.15s" }}>
          {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
          {inquiries === null && !error && <LogoLoader />}

          {inquiries !== null && inquiries.length === 0 && (
            <div
              style={{
                padding: "48px 24px",
                textAlign: "center",
                color: "var(--color-text-muted)",
                border: "1px dashed var(--color-border)",
                borderRadius: 12,
              }}
            >
              등록된 문의가 없습니다.
            </div>
          )}

          {inquiries !== null && inquiries.length > 0 && (
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              {inquiries.map((inquiry) => (
                <li key={inquiry.id}>
                  <Link
                    to={`/inquiries/${inquiry.id}`}
                    style={cardStyle}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--color-button-bg)")}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "var(--color-surface)")}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: 15, color: "var(--color-text)" }}>{inquiry.subject}</strong>
                      <span style={{ fontSize: 12, fontWeight: 700, color: STATUS_COLOR[inquiry.status] }}>
                        {STATUS_LABEL[inquiry.status]}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: 8 }}>
                      {inquiry.inquirerName} · {new Date(inquiry.createdAt).toLocaleDateString()}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
