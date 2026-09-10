import { useEffect, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { apiJson } from "../api/client";
import type { InquiryStatus, InquirySummary } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { InquiryStatusFilter } from "../components/InquiryStatusFilter";
import { useTheme } from "../theme/ThemeContext";
import companyLogo from "../image/company_logo.webp";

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

export function InquiryMainPage() {
  const { loading: authLoading, user } = useAuth();
  const { theme } = useTheme();
  const [status, setStatus] = useState<InquiryStatus | null>(null);
  const [myInquiries, setMyInquiries] = useState<InquirySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // 로그인한 회원이 직접 남긴 문의 현황이라, 로그인 전에는 조회하지 않는다.
    if (authLoading || !user) return;
    const query = status ? `?status=${status}` : "";
    apiJson<InquirySummary[]>(`/inquiries/mine${query}`)
      .then(setMyInquiries)
      .catch(() => setError("내 문의 현황을 불러오지 못했습니다."));
  }, [authLoading, user, status]);

  return (
    <div>
      <Header />
      <div style={{ minHeight: "calc(100vh - 73px)" }}>
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "40px 24px" }}>
        <div
          className="inquiries-fade-up"
          style={{
            ...cardStyle,
            textAlign: "center",
            padding: "30px 24px",
            marginBottom: 32,
          }}
        >
          <img
            src={companyLogo}
            alt=""
            height={40}
            style={{ display: "block", margin: "0 auto 5px", filter: theme === "dark" ? "invert(1)" : "none" }}
          />
          <h1 style={{ margin: "0 0 5px" }}>문의</h1>
          <p style={{ margin: "0 0 0px", fontSize: 14, color: "var(--color-text-muted)" }}>
            제품을 쓰다 막힌 부분, 오류 제보, 필요한 기능 무엇이든 좋아요.
          </p>
          <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--color-text-muted)" }}>
            담당자 답변 시 오른쪽 플로팅 버튼에 알람이 떠요.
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
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 4 }}>
              <h2 style={{ margin: 0, fontSize: 18, color: "var(--color-text)" }}>
                My 문의
              </h2>
              <InquiryStatusFilter status={status} onChange={setStatus} />
            </div>
            <p style={{ margin: "0 0 16px", fontSize: 13, color: "var(--color-text-muted)" }}>
              내가 남긴 문의 현황을 확인할 수 있습니다.
            </p>

            {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
            {myInquiries === null && !error && <LogoLoader />}

            {myInquiries !== null && myInquiries.length === 0 && (
              <div
                style={{
                  padding: "48px 0",
                  textAlign: "center",
                  color: "var(--color-text-muted)",
                  border: "1px dashed var(--color-border)",
                  borderRadius: 12,
                }}
              >
                등록한 문의가 없습니다.
              </div>
            )}

            {myInquiries !== null && myInquiries.length > 0 && (
              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
                {myInquiries.map((inquiry) => (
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
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
