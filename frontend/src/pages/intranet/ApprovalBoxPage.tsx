import { useEffect, useState, type MouseEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  APPROVAL_BOXES,
  BOX_LABEL,
  fetchApprovalBox,
  fetchPendingApprovalCount,
  formatAmount,
  type ApprovalBox,
  type ApprovalSummary,
} from "../../api/approvals";
import { ApiError } from "../../api/client";
import type { PageResponse } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { EmptyStateCard } from "../../components/EmptyStateCard";
import { FormBadge, StatusBadge } from "../../components/intranet/ApprovalBits";
import { ErrorRetry } from "../../components/ErrorRetry";
import { Header } from "../../components/Header";
import { LogoLoader } from "../../components/LogoLoader";
import { Pagination } from "../../components/Pagination";
import { formatDateTime } from "../../lib/format";
import { hoverLinkCardStyle, listHeaderPrimaryButtonStyle } from "../../styles/shared";

// 게시판 목록 카드와 같은 hover (테두리·그림자)
function hoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-primary)";
  e.currentTarget.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.06)";
}
function unhoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-border)";
  e.currentTarget.style.boxShadow = "none";
}

const EMPTY_TEXT: Record<ApprovalBox, string> = {
  PENDING: "결재할 문서가 없습니다.",
  DRAFTED: "기안한 문서가 없습니다.",
  CC: "참조로 받은 문서가 없습니다.",
  DONE: "결재한 문서가 없습니다.",
};

function isBox(value: string | null): value is ApprovalBox {
  return value !== null && (APPROVAL_BOXES as string[]).includes(value);
}

// 결재함: 결재 대기 / 기안함 / 참조함 / 완료함. 탭과 쪽 번호는 주소(?box=&page=)에 둔다 (상세를 봤다가 돌아와도 같은 자리)
export function ApprovalBoxPage() {
  const { user } = useAuth();
  const canDecide = !!user && (user.roles.includes("ROLE_MANAGER") || user.roles.includes("ROLE_ADMIN"));
  const [params, setParams] = useSearchParams();
  const requested = params.get("box");
  // 결재할 수 없는 직원은 기안함부터
  const box: ApprovalBox = isBox(requested) ? requested : canDecide ? "PENDING" : "DRAFTED";
  const page = Math.max(0, Number(params.get("page") ?? 0) || 0);
  const [data, setData] = useState<{ key: string; page: PageResponse<ApprovalSummary> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  // 값을 올리면 지금 탭을 다시 읽는다 (불러오기 실패 후 다시 시도)
  const [attempt, setAttempt] = useState(0);
  const key = `${box}:${page}`;

  useEffect(() => {
    let cancelled = false;
    fetchApprovalBox(box, page)
      .then((result) => {
        if (cancelled) return;
        setData({ key: `${box}:${page}`, page: result });
        setError(null);
      })
      .catch((err) => !cancelled && setError(err instanceof ApiError && err.message ? err.message : "결재함을 불러오지 못했습니다."));
    return () => {
      cancelled = true;
    };
  }, [box, page, attempt]);

  useEffect(() => {
    if (!canDecide) return;
    let cancelled = false;
    fetchPendingApprovalCount()
      .then((count) => !cancelled && setPendingCount(count))
      .catch(() => {
        // 수는 덤이라 못 읽으면 표시만 뺀다
      });
    return () => {
      cancelled = true;
    };
  }, [canDecide, key]);

  const tabs = canDecide ? APPROVAL_BOXES : APPROVAL_BOXES.filter((b) => b !== "PENDING");
  const current = data?.key === key ? data.page : null;

  function go(next: { box?: ApprovalBox; page?: number }) {
    const nextParams = new URLSearchParams();
    nextParams.set("box", next.box ?? box);
    const nextPage = next.page ?? 0;
    if (nextPage > 0) nextParams.set("page", String(nextPage));
    setParams(nextParams);
  }

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "40px 24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
          <h1 style={{ margin: 0 }}>결재함</h1>
          <Link to="/intranet/approval/new" className="outline-primary-button" style={listHeaderPrimaryButtonStyle}>
            기안하기
          </Link>
        </div>

        <div
          role="tablist"
          aria-label="결재함 종류"
          className="notice-scope"
          style={{ display: "inline-grid", gridTemplateColumns: `repeat(${tabs.length}, 1fr)`, position: "relative", padding: 4, marginBottom: 16, borderRadius: 10, backgroundColor: "var(--color-button-bg)" }}
        >
          {/* 골라진 칸 뒤의 흰 판이 옆 칸으로 미끄러진다 (공지 범위 탭과 같은 모양) */}
          <span
            aria-hidden="true"
            className="notice-scope-thumb"
            style={{
              position: "absolute",
              top: 4,
              bottom: 4,
              left: 4,
              width: `calc((100% - 8px) / ${tabs.length})`,
              borderRadius: 8,
              backgroundColor: "var(--color-surface)",
              boxShadow: "0 1px 3px rgba(0, 0, 0, 0.08)",
              transform: `translateX(${Math.max(0, tabs.indexOf(box)) * 100}%)`,
            }}
          />
          {tabs.map((tab) => {
            const selected = tab === box;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => go({ box: tab })}
                className="notice-scope-tab"
                style={{
                  position: "relative",
                  padding: "7px 16px",
                  fontSize: 13,
                  fontWeight: 600,
                  fontFamily: "inherit",
                  color: selected ? "var(--color-text)" : "var(--color-text-muted)",
                  background: "transparent",
                  border: "none",
                  borderRadius: 8,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {BOX_LABEL[tab]}
                {tab === "PENDING" && pendingCount !== null && pendingCount > 0 && (
                  <span aria-label={`결재 대기 ${pendingCount}건`} style={{ marginLeft: 6, color: "var(--color-danger)" }}>
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <ErrorRetry
            message={error}
            onRetry={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          />
        )}
        {current === null ? (
          !error && <LogoLoader />
        ) : current.content.length === 0 ? (
          <EmptyStateCard>{EMPTY_TEXT[box]}</EmptyStateCard>
        ) : (
          <>
            <ul aria-label={BOX_LABEL[box]} style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              {current.content.map((doc) => (
                <li key={doc.id}>
                  <Link to={`/intranet/approval/${doc.id}`} style={hoverLinkCardStyle} onMouseEnter={hoverCard} onMouseLeave={unhoverCard}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                      <FormBadge form={doc.form} />
                      <StatusBadge doc={doc} />
                      {doc.docNo && <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{doc.docNo}</span>}
                    </div>
                    <strong style={{ fontSize: 16, color: "var(--color-text)" }}>{doc.title}</strong>
                    <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: 8 }}>
                      {doc.drafterName}
                      {doc.drafterDepartment && ` · ${doc.drafterDepartment}`}
                      {doc.amount !== null && ` · ${formatAmount(doc.amount)}`}
                      {" · "}
                      {doc.submittedAt ? `상신 ${formatDateTime(doc.submittedAt)}` : `저장 ${formatDateTime(doc.updatedAt)}`}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <div style={{ marginTop: 20 }}>
              <Pagination page={current.page} totalPages={current.totalPages} onChange={(next) => go({ page: next })} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

