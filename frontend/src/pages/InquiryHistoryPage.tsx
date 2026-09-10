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

export function InquiryHistoryPage() {
  const { loading: authLoading, user } = useAuth();
  const [status, setStatus] = useState<InquiryStatus | null>(null);
  const [inquiries, setInquiries] = useState<InquirySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user) return;
    const query = status ? `?status=${status}` : "";
    apiJson<InquirySummary[]>(`/inquiries/mine${query}`)
      .then(setInquiries)
      .catch(() => setError("문의 내역을 불러오지 못했습니다."));
  }, [authLoading, user, status]);

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "40px 24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 8 }}>
          <h1 style={{ margin: 0, color: "var(--color-text)" }}>문의 목록</h1>
          {user && <InquiryStatusFilter status={status} onChange={setStatus} />}
        </div>
        <p style={{ margin: "0 0 24px", fontSize: 14, color: "var(--color-text-muted)" }}>
          로그인한 계정으로 제출한 문의 내역을 확인할 수 있습니다.
        </p>

        {!authLoading && !user && (
          <div
            style={{
              padding: "48px 24px",
              textAlign: "center",
              color: "var(--color-text-muted)",
              border: "1px dashed var(--color-border)",
              borderRadius: 12,
            }}
          >
            <p style={{ margin: "0 0 16px" }}>로그인 후 이용할 수 있습니다.</p>
            <Link to="/login" style={{ color: "var(--color-primary)", fontWeight: 600, textDecoration: "none" }}>
              로그인하러 가기
            </Link>
          </div>
        )}

        {user && (
          <>
            {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
            {inquiries === null && !error && (
              <LogoLoader />
            )}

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
                <p style={{ margin: "0 0 16px" }}>등록된 문의 내역이 없습니다.</p>
                <Link
                  to="/inquiries/new"
                  style={{ color: "var(--color-primary)", fontWeight: 600, textDecoration: "none" }}
                >
                  문의 등록하기
                </Link>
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
                        {new Date(inquiry.createdAt).toLocaleDateString()}
                        {inquiry.assignedUserName && ` · 담당자: ${inquiry.assignedUserName}`}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
