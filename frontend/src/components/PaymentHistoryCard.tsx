import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { REASON_LABELS, fetchMyPayments, formatWon, type Payment } from "../api/billing";
import type { PageResponse } from "../api/types";
import { planById, type PlanId } from "../data/plans";
import { formatDateTime } from "../lib/format";
import { panelCardStyle } from "../styles/shared";
import { ErrorRetry } from "./ErrorRetry";
import { LogoLoader } from "./LogoLoader";
import { Pagination } from "./Pagination";

// 마이페이지 "결제 내역" (모의 결제): 결제·환불을 최신순으로 10건씩, 줄을 누르면 영수증
export function PaymentHistoryCard() {
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<Payment> | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(false);
    fetchMyPayments(page)
      .then((result) => !cancelled && setData(result))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [page, attempt]);

  return (
    <section aria-label="결제 내역" style={{ ...panelCardStyle, marginBottom: 16 }}>
      <h2 style={{ margin: "0 0 12px", fontSize: 16 }}>결제 내역</h2>
      {error ? (
        <ErrorRetry message="결제 내역을 불러오지 못했습니다." onRetry={() => setAttempt((n) => n + 1)} style={{ margin: 0 }} />
      ) : data === null ? (
        <LogoLoader size={24} style={{ padding: "12px 0" }} />
      ) : data.content.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: "var(--color-text-muted)" }}>
          아직 결제 내역이 없습니다. <Link to="/pricing" style={{ color: "var(--color-primary)" }}>요금제 보기</Link>
        </p>
      ) : (
        <>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {data.content.map((p) => (
              <li key={p.id} style={{ borderTop: "1px solid var(--color-border)" }}>
                <Link
                  to={`/mypage/payments/${p.id}`}
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "10px 0", textDecoration: "none", color: "inherit", fontSize: 14 }}
                >
                  <span style={{ minWidth: 0 }}>
                    <span style={{ fontWeight: 600 }}>
                      {planById(p.plan.toLowerCase() as PlanId).name} · {p.billingCycle === "YEARLY" ? "연간" : "월간"}
                    </span>
                    <span style={{ marginLeft: 8, fontSize: 12, color: "var(--color-text-muted)" }}>
                      {REASON_LABELS[p.reason]}
                      {p.refunded ? " · 환불됨" : ""}
                    </span>
                    <span style={{ display: "block", fontSize: 12, color: "var(--color-text-muted)" }}>{formatDateTime(p.createdAt)}</span>
                  </span>
                  <span style={{ fontWeight: 700, whiteSpace: "nowrap", color: p.kind === "REFUND" ? "var(--color-danger)" : "var(--color-text)" }}>
                    {p.kind === "REFUND" ? "- " : ""}
                    {formatWon(p.amount)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div style={{ marginTop: 12 }}>
            <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
          </div>
        </>
      )}
    </section>
  );
}
