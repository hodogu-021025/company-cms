import { useEffect, useState, type CSSProperties } from "react";
import { Link, useLocation } from "react-router-dom";
import { ApiError } from "../../api/client";
import {
  REASON_LABELS,
  adminRefund,
  cardLabel,
  fetchAdminPaymentSummary,
  fetchAdminRefundQuote,
  fetchAdminPayments,
  formatWon,
  type AdminPaymentSummary,
  type Payment,
  type PaymentKind,
} from "../../api/billing";
import type { PageResponse } from "../../api/types";
import { EmptyStateCard } from "../../components/EmptyStateCard";
import { ErrorRetry } from "../../components/ErrorRetry";
import { Header } from "../../components/Header";
import { ListSearchForm } from "../../components/ListSearchForm";
import { LogoLoader } from "../../components/LogoLoader";
import { Pagination } from "../../components/Pagination";
import { planById, type PlanId } from "../../data/plans";
import { formatDateTime } from "../../lib/format";
import { panelCardStyle, smallButtonStyle } from "../../styles/shared";

const KIND_FILTERS: { value: PaymentKind | ""; label: string }[] = [
  { value: "", label: "전체" },
  { value: "PAYMENT", label: "결제" },
  { value: "REFUND", label: "환불" },
];

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError && err.message ? err.message : fallback;
}

// 결제 관리 (관리자, 모의 결제): 이번 달 결제·환불 합계, 모든 거래 목록(주문번호·구매자 검색), 영수증, 이용 중인 기간의 결제 환불
export function PaymentAdminPage() {
  const intranet = useLocation().pathname.startsWith("/intranet");
  const [summary, setSummary] = useState<AdminPaymentSummary | null>(null);
  const [data, setData] = useState<PageResponse<Payment> | null>(null);
  const [page, setPage] = useState(0);
  const [kind, setKind] = useState<PaymentKind | "">("");
  const [query, setQuery] = useState("");
  // loadError: 목록을 못 읽음 (다시 시도) / error: 환불 같은 작업 실패
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    // 다른 구분·쪽을 읽으면 지난 오류는 지운다 (예전에는 다시 잘 읽혀도 빨간 오류 문구가 남았다)
    setLoadError(null);
    setError(null);
    fetchAdminPayments(page, kind, query)
      .then((result) => !cancelled && setData(result))
      .catch((err) => !cancelled && setLoadError(errorMessage(err, "결제 내역을 불러오지 못했습니다.")));
    fetchAdminPaymentSummary()
      .then((result) => !cancelled && setSummary(result))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [page, kind, query, reloadKey]);

  async function refund(p: Payment) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      // 확인창에 지금 환불하면 돌려줄 금액을 보여 준다 (실제 환불액은 누르는 순간 다시 계산해 몇 원 적을 수 있다)
      const { amount } = await fetchAdminRefundQuote(p.id);
      const refundText = amount > 0 ? `남은 기간 약 ${formatWon(amount)}을 환불하고` : "남은 기간이 없어 환불 없이";
      if (!window.confirm(`${p.buyerName}님의 ${planName(p)} 결제(${p.orderId})를 환불할까요?\n${refundText} 그 계정의 구독은 바로 해지됩니다.`)) return;
      const result = await adminRefund(p.id);
      setNotice(result.refund ? `${formatWon(result.refund.amount)}을 환불하고 구독을 해지했습니다.` : "남은 기간이 없어 환불 없이 구독을 해지했습니다.");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(errorMessage(err, "환불하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  }

  const receiptPath = (id: number) => `${intranet ? "/intranet" : ""}/admin/payments/${id}`;

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 16px" }}>
        <h1 style={{ margin: "0 0 8px", color: "var(--color-text)" }}>결제 관리</h1>
        <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
          모의 결제(데모)의 결제·환불 기록입니다. 실제 금액은 오가지 않습니다. 이용 중인 기간의 결제를 환불하면 남은 기간을 일할 계산해 돌려주고 구독을 해지합니다.
        </p>

        {summary && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 16 }} aria-label="이번 달 합계">
            <SummaryCard label={`${summary.month} 결제`} value={formatWon(summary.paidAmount)} sub={`${summary.paidCount}건`} />
            <SummaryCard label={`${summary.month} 환불`} value={formatWon(summary.refundAmount)} sub={`${summary.refundCount}건`} />
            <SummaryCard label="순매출" value={formatWon(summary.paidAmount - summary.refundAmount)} sub="결제 - 환불" />
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          <div role="group" aria-label="구분" style={{ display: "flex", gap: 6 }}>
            {KIND_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={kind === f.value}
                onClick={() => {
                  setKind(f.value);
                  setPage(0);
                }}
                style={{ ...smallButtonStyle, ...(kind === f.value ? activeFilter : {}) }}
              >
                {f.label}
              </button>
            ))}
          </div>
          <ListSearchForm
            value={query}
            label="주문번호·구매자 검색"
            onSearch={(q) => {
              setQuery(q);
              setPage(0);
            }}
          />
        </div>

        {error && (
          <p role="alert" style={{ margin: "0 0 12px", fontSize: 14, color: "var(--color-danger)" }}>
            {error}
          </p>
        )}
        {notice && (
          <p role="status" style={{ margin: "0 0 12px", fontSize: 14, color: "var(--color-primary)" }}>
            {notice}
          </p>
        )}

        <section style={{ ...panelCardStyle, padding: 0, overflowX: "auto" }} aria-label="결제 내역">
          {data === null ? (
            loadError ? (
              <ErrorRetry message={loadError} onRetry={() => setReloadKey((k) => k + 1)} style={{ margin: 0, padding: 20 }} />
            ) : (
              <LogoLoader size={28} style={{ padding: "28px 0" }} />
            )
          ) : data.content.length === 0 ? (
            <EmptyStateCard style={{ border: "none" }}>{query ? "검색 결과가 없습니다." : "아직 결제 내역이 없습니다."}</EmptyStateCard>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 820 }}>
              <thead>
                <tr style={{ color: "var(--color-text-muted)", fontSize: 12 }}>
                  <th style={thStyle}>일시</th>
                  <th style={thStyle}>주문번호</th>
                  <th style={thStyle}>구매자</th>
                  <th style={thStyle}>상품</th>
                  <th style={thStyle}>구분</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>금액</th>
                  <th style={thStyle}>결제 수단</th>
                  <th style={thStyle}></th>
                </tr>
              </thead>
              <tbody>
                {data.content.map((p) => (
                  <tr key={p.id} style={{ borderTop: "1px solid var(--color-border)" }}>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>{formatDateTime(p.createdAt)}</td>
                    <td style={tdStyle}>
                      <Link to={receiptPath(p.id)} style={{ color: "var(--color-primary)", fontWeight: 600 }}>
                        {p.orderId}
                      </Link>
                    </td>
                    <td style={tdStyle}>
                      <div>{p.buyerName}</div>
                      <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{p.buyerEmail}</div>
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                      {planName(p)} · {p.billingCycle === "YEARLY" ? "연간" : "월간"}
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>{REASON_LABELS[p.reason]}</td>
                    <td style={{ ...tdStyle, textAlign: "right", whiteSpace: "nowrap", fontWeight: 700, color: p.kind === "REFUND" ? "var(--color-danger)" : "var(--color-text)" }}>
                      {p.kind === "REFUND" ? "- " : ""}
                      {formatWon(p.amount)}
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap", color: "var(--color-text-muted)" }}>{cardLabel(p)}</td>
                    <td style={{ ...tdStyle, textAlign: "right", whiteSpace: "nowrap" }}>
                      {p.refunded ? (
                        <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>환불됨</span>
                      ) : p.refundable ? (
                        <button type="button" disabled={busy} onClick={() => refund(p)} style={{ ...smallButtonStyle, color: "var(--color-danger)" }}>
                          환불
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        {data && (
          <div style={{ marginTop: 16 }}>
            <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
          </div>
        )}
      </div>
    </div>
  );
}

function planName(p: Payment) {
  return planById(p.plan.toLowerCase() as PlanId).name;
}

function SummaryCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div style={{ ...panelCardStyle, padding: 16 }}>
      <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: "var(--color-text)", margin: "4px 0 2px" }}>{value}</div>
      <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{sub}</div>
    </div>
  );
}

const thStyle: CSSProperties = { textAlign: "left", fontWeight: 600, padding: "10px 14px", whiteSpace: "nowrap", backgroundColor: "var(--color-button-bg)" };
const tdStyle: CSSProperties = { padding: "10px 14px", color: "var(--color-text)", verticalAlign: "top" };
const activeFilter: CSSProperties = { backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", borderColor: "var(--color-primary)" };
