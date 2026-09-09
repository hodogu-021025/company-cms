import { useEffect, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { apiJson } from "../../api/client";
import type { InquiryStatus, InquirySummary } from "../../api/types";
import { Header } from "../../components/Header";
import { InquiryStatusFilter } from "../../components/InquiryStatusFilter";

const STATUS_LABEL: Record<InquiryStatus, string> = {
  PENDING: "대기중",
  COMPLETED: "완료",
};

const STATUS_COLOR: Record<InquiryStatus, string> = {
  PENDING: "var(--color-danger)",
  COMPLETED: "var(--color-text-muted)",
};

const thStyle: CSSProperties = {
  padding: "10px 12px",
  fontSize: 13,
  fontWeight: 600,
  color: "var(--color-text-muted)",
};

const tdStyle: CSSProperties = {
  padding: "10px 12px",
  fontSize: 13,
  color: "var(--color-text)",
};

export function InquiryAdminListPage() {
  const [status, setStatus] = useState<InquiryStatus | null>(null);
  const [inquiries, setInquiries] = useState<InquirySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const query = status ? `?status=${status}` : "";
    apiJson<InquirySummary[]>(`/inquiries${query}`)
      .then(setInquiries)
      .catch(() => setError("문의 목록을 불러오지 못했습니다."))
      .finally(() => setLoading(false));
  }, [status]);

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 960, margin: "40px auto", padding: "0 24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 24 }}>
          <h1 style={{ margin: 0, color: "var(--color-text)" }}>문의 관리</h1>
          <InquiryStatusFilter status={status} onChange={setStatus} />
        </div>

        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
        {loading && <p style={{ color: "var(--color-text-muted)" }}>불러오는 중...</p>}

        {!loading && inquiries.length === 0 && (
          <div
            style={{
              padding: "48px 24px",
              textAlign: "center",
              color: "var(--color-text-muted)",
              border: "1px dashed var(--color-border)",
              borderRadius: 12,
            }}
          >
            해당하는 문의가 없습니다.
          </div>
        )}

        {!loading && inquiries.length > 0 && (
          <div
            style={{
              backgroundColor: "var(--color-surface)",
              border: "1px solid var(--color-border)",
              borderRadius: 12,
              overflow: "hidden",
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--color-border)", textAlign: "left" }}>
                  <th style={thStyle}>문의자</th>
                  <th style={thStyle}>제목</th>
                  <th style={thStyle}>상태</th>
                  <th style={thStyle}>담당자</th>
                  <th style={thStyle}>등록일</th>
                </tr>
              </thead>
              <tbody>
                {inquiries.map((inquiry) => (
                  <tr key={inquiry.id} style={{ borderBottom: "1px solid var(--color-border)" }}>
                    <td style={tdStyle}>{inquiry.inquirerName}</td>
                    <td style={tdStyle}>
                      <Link to={`/inquiries/${inquiry.id}`} style={{ color: "var(--color-primary)", fontWeight: 600, textDecoration: "none" }}>
                        {inquiry.subject}
                      </Link>
                    </td>
                    <td style={tdStyle}>
                      <span style={{ fontWeight: 700, color: STATUS_COLOR[inquiry.status] }}>
                        {STATUS_LABEL[inquiry.status]}
                      </span>
                    </td>
                    <td style={tdStyle}>{inquiry.assignedUserName ?? "-"}</td>
                    <td style={tdStyle}>{new Date(inquiry.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
