import { useEffect, useState, type CSSProperties } from "react";
import { formatDate } from "../../lib/format";
import { Link, useSearchParams } from "react-router-dom";
import { apiJson } from "../../api/client";
import type { InquiryStatus, InquirySummary, PageResponse } from "../../api/types";
import { Header } from "../../components/Header";
import { INQUIRY_STATUS_COLOR, INQUIRY_STATUS_LABEL } from "../../data/inquiryStatus";
import { InquiryStatusFilter } from "../../components/InquiryStatusFilter";
import { Pagination } from "../../components/Pagination";
import { pageFromSearch } from "../../lib/paging";

import { LogoLoader } from "../../components/LogoLoader";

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
  // 어떤 필터로 받아온 결과인지(key)를 함께 저장해, "로딩 중"을 별도 state로 두지 않고
  // 현재 필터와 결과의 key가 다르면 로딩 중으로 본다. 필터를 빠르게 바꿨을 때 늦게 도착한
  // 이전 응답이 새 결과를 덮어쓰는 일도 cancelled 플래그로 막는다.
  const [result, setResult] = useState<{ key: string; data: PageResponse<InquirySummary> | null; error: string | null } | null>(null);
  // 현재 페이지는 URL(?page=, 1부터)에 둔다. 상세를 봤다가 뒤로 가도 같은 페이지로 돌아온다.
  const [searchParams, setSearchParams] = useSearchParams();
  const page = pageFromSearch(searchParams.get("page"));
  const key = `${status ?? "ALL"}:${page}`;

  const goToPage = (next: number) => {
    setSearchParams((prev) => {
      if (next <= 0) prev.delete("page");
      else prev.set("page", String(next + 1));
      return prev;
    });
    // 페이지를 바꾸면 목록 맨 위로 부드럽게. 동작 줄이기 설정이면 바로 이동한다.
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const changeStatus = (next: InquiryStatus | null) => {
    setStatus(next);
    goToPage(0);
  };

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), size: "10" });
    if (status) params.set("status", status);
    apiJson<PageResponse<InquirySummary>>(`/inquiries?${params}`)
      .then((data) => !cancelled && setResult({ key, data, error: null }))
      .catch(() => !cancelled && setResult({ key, data: null, error: "문의 목록을 불러오지 못했습니다." }));
    return () => {
      cancelled = true;
    };
  }, [status, page, key]);

  const loading = result?.key !== key;
  const data = result?.data ?? null;
  const inquiries = data?.content ?? [];
  const error = loading ? null : result?.error;

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 24 }}>
          <h1 style={{ margin: 0, color: "var(--color-text)" }}>문의 관리</h1>
          <InquiryStatusFilter status={status} onChange={changeStatus} />
        </div>

        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
        {loading && <LogoLoader />}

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
                  <th style={{ ...thStyle, width: 64 }}>번호</th>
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
                    <td style={{ ...tdStyle, color: "var(--color-text-muted)", fontVariantNumeric: "tabular-nums" }}>#{inquiry.id}</td>
                    <td style={tdStyle}>{inquiry.inquirerName}</td>
                    <td style={tdStyle}>
                      <Link to={`/inquiries/${inquiry.id}`} style={{ color: "var(--color-primary)", fontWeight: 600, textDecoration: "none" }}>
                        {inquiry.subject}
                      </Link>
                    </td>
                    <td style={tdStyle}>
                      <span style={{ fontWeight: 700, color: INQUIRY_STATUS_COLOR[inquiry.status] }}>
                        {INQUIRY_STATUS_LABEL[inquiry.status]}
                      </span>
                    </td>
                    <td style={tdStyle}>{inquiry.assignedUserName ?? "-"}</td>
                    <td style={tdStyle}>{formatDate(inquiry.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && data && <Pagination page={data.page} totalPages={data.totalPages} onChange={goToPage} />}
      </div>
    </div>
  );
}
