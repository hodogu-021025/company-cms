import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiJson } from "../api/client";
import type { InquiryStatus, InquirySummary, PageResponse } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { INQUIRY_STATUS_COLOR, INQUIRY_STATUS_LABEL } from "../data/inquiryStatus";
import { linkCardStyle } from "../styles/shared";
import { InquiryStatusFilter } from "../components/InquiryStatusFilter";
import { Pagination } from "../components/Pagination";
import { pageFromSearch } from "../lib/paging";

import { LogoLoader } from "../components/LogoLoader";

export function InquiryListPage() {
  const { loading: authLoading } = useAuth();
  const [status, setStatus] = useState<InquiryStatus | null>(null);
  const [result, setResult] = useState<PageResponse<InquirySummary> | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 현재 페이지는 URL(?page=, 1부터)에 둔다. 상세를 봤다가 뒤로 가도 같은 페이지로 돌아온다.
  const [searchParams, setSearchParams] = useSearchParams();
  const page = pageFromSearch(searchParams.get("page"));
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

  // 로그인 세션 복원이 끝나기 전에 요청을 보내면 accessToken이 아직 없어 비로그인 취급을 받아
  // 직원/본인 문의도 "비공개"로 가려져 내려오므로, 로그인 확인이 끝난 뒤 요청한다.
  useEffect(() => {
    if (authLoading) return;
    const params = new URLSearchParams({ page: String(page), size: "10" });
    if (status) params.set("status", status);
    apiJson<PageResponse<InquirySummary>>(`/inquiries?${params}`)
      .then(setResult)
      .catch(() => setError("문의 목록을 불러오지 못했습니다."));
  }, [authLoading, status, page]);

  const inquiries = result?.content ?? null;

  return (
    <div>
      <Header />
      <div style={{ minHeight: "calc(100vh - 73px)" }}>
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "40px 24px" }}>
        <div
          className="inquiries-fade-up"
          style={{
            ...linkCardStyle,
            display: "block",
            padding: "30px 24px",
            marginBottom: 32,
            position: "relative",
            zIndex: 2,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 4 }}>
            <h1 style={{ margin: 0, fontSize: 18, color: "var(--color-text)" }}>문의 목록</h1>
            <InquiryStatusFilter status={status} onChange={changeStatus} />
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
                    style={linkCardStyle}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--color-button-bg)")}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "var(--color-surface)")}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: 15, color: "var(--color-text)" }}>{inquiry.subject}</strong>
                      <span style={{ fontSize: 12, fontWeight: 700, color: INQUIRY_STATUS_COLOR[inquiry.status] }}>
                        {INQUIRY_STATUS_LABEL[inquiry.status]}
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

          {result && <Pagination page={result.page} totalPages={result.totalPages} onChange={goToPage} />}
        </div>
      </div>
      </div>
    </div>
  );
}
