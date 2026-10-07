import { useEffect, useState, type CSSProperties } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { REASON_LABELS, cardLabel, fetchAdminPayment, fetchMyPayment, formatWon, type Payment } from "../api/billing";
import { Header } from "../components/Header";
import { LogoLoader } from "../components/LogoLoader";
import { planById, type PlanId } from "../data/plans";
import { formatDate, formatDateTime } from "../lib/format";
import { panelCardStyle } from "../styles/shared";

// 영수증 (모의 결제). 고객은 자기 결제만(/mypage/payments/:id), 관리자는 모든 결제(/admin/payments/:id)를 본다. 인쇄하면 영수증만 찍힌다
export function PaymentReceiptPage({ admin = false }: { admin?: boolean }) {
  const { id } = useParams();
  const location = useLocation();
  const state = (location.state ?? {}) as { justPaid?: boolean; refundId?: number | null };
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPayment(null);
    setError(null);
    // 주소의 번호가 숫자가 아니면 묻지 않고 "찾을 수 없음" (예전에는 /payments/NaN 을 물어 "불러오지 못했습니다"가 떴다)
    if (!/^\d+$/.test(id ?? "")) {
      setError("결제 내역을 찾을 수 없습니다.");
      return;
    }
    const paymentId = Number(id);
    (admin ? fetchAdminPayment(paymentId) : fetchMyPayment(paymentId))
      .then((p) => !cancelled && setPayment(p))
      .catch((err) => !cancelled && setError(err instanceof ApiError && err.status === 404 ? "결제 내역을 찾을 수 없습니다." : "영수증을 불러오지 못했습니다."));
    return () => {
      cancelled = true;
    };
  }, [id, admin]);

  const intranet = location.pathname.startsWith("/intranet");
  const backTo = admin ? `${intranet ? "/intranet" : ""}/admin/payments` : "/mypage";
  const receiptPath = (paymentId: number) => (admin ? `${intranet ? "/intranet" : ""}/admin/payments/${paymentId}` : `/mypage/payments/${paymentId}`);
  const refund = payment?.kind === "REFUND";

  return (
    <div>
      <div className="no-print">
        <Header />
      </div>
      <div style={{ maxWidth: 560, margin: "40px auto", padding: "0 16px" }}>
        <div className="no-print" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <Link to={backTo} style={{ fontSize: 14, color: "var(--color-text-muted)", textDecoration: "none" }}>
            ‹ {admin ? "결제 관리" : "마이페이지"}
          </Link>
          {payment && (
            <button type="button" onClick={() => window.print()} style={printButton}>
              인쇄
            </button>
          )}
        </div>

        {state.justPaid && payment && (
          <p role="status" className="no-print" style={{ margin: "0 0 12px", padding: "12px 14px", borderRadius: 10, backgroundColor: "var(--color-button-bg)", color: "var(--color-primary)", fontWeight: 600, fontSize: 14 }}>
            결제가 완료되었습니다. {planById(payment.plan.toLowerCase() as PlanId).name}을 바로 이용할 수 있습니다.
            {state.refundId && (
              <>
                {" "}
                <Link to={`/mypage/payments/${state.refundId}`} style={{ color: "var(--color-primary)" }}>
                  기존 구독 환불 영수증
                </Link>
              </>
            )}
          </p>
        )}

        {error ? (
          <p style={{ color: "var(--color-danger)" }}>{error}</p>
        ) : payment === null ? (
          <LogoLoader size={28} style={{ padding: "40px 0" }} />
        ) : (
          <section aria-label="영수증" className="print-area" style={{ ...panelCardStyle, padding: 28 }}>
            <div style={{ textAlign: "center", marginBottom: 20 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--color-primary)", letterSpacing: 2 }}>STAR</div>
              <h1 style={{ margin: "6px 0 4px", fontSize: 22, color: "var(--color-text)" }}>{refund ? "환불 영수증" : "결제 영수증"}</h1>
              <div style={{ fontSize: 30, fontWeight: 800, color: refund ? "var(--color-danger)" : "var(--color-text)" }}>
                {refund ? "- " : ""}
                {formatWon(payment.amount)}
              </div>
              {/* 환불 영수증 ↔ 원래 결제 영수증을 서로 잇는다 */}
              {payment.refunded && (
                <div style={{ marginTop: 6, fontSize: 13, fontWeight: 600, color: "var(--color-danger)" }}>
                  환불된 결제
                  {payment.refundId != null && (
                    <>
                      {" · "}
                      <Link className="no-print" to={receiptPath(payment.refundId)} style={{ color: "var(--color-primary)" }}>
                        환불 영수증
                      </Link>
                    </>
                  )}
                </div>
              )}
              {refund && payment.originalPaymentId != null && (
                <div className="no-print" style={{ marginTop: 6, fontSize: 13 }}>
                  <Link to={receiptPath(payment.originalPaymentId)} style={{ color: "var(--color-primary)", fontWeight: 600 }}>
                    원래 결제 영수증
                  </Link>
                </div>
              )}
            </div>
            <dl style={{ margin: 0 }}>
              <Item label="주문번호" value={payment.orderId} />
              <Item label="구분" value={REASON_LABELS[payment.reason]} />
              <Item label="상품" value={`${planById(payment.plan.toLowerCase() as PlanId).name} · ${payment.billingCycle === "YEARLY" ? "연간" : "월간"} 구독`} />
              {payment.periodStart && payment.periodEnd && <Item label="이용 기간" value={`${formatDate(payment.periodStart)} ~ ${formatDate(payment.periodEnd)}`} />}
              <Item label={refund ? "환불 일시" : "결제 일시"} value={formatDateTime(payment.createdAt)} />
              <Item label="결제 수단" value={cardLabel(payment)} />
              <Item label="승인번호" value={payment.approvalNo} />
              <Item label="구매자" value={`${payment.buyerName} (${payment.buyerEmail})`} />
            </dl>
            <p style={{ margin: "20px 0 0", fontSize: 12, color: "var(--color-text-muted)", textAlign: "center" }}>데모 결제로 실제 금액은 청구되지 않았습니다.</p>
          </section>
        )}
      </div>
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "9px 0", borderBottom: "1px solid var(--color-border)", fontSize: 14 }}>
      <dt style={{ color: "var(--color-text-muted)", flexShrink: 0 }}>{label}</dt>
      <dd style={{ margin: 0, color: "var(--color-text)", textAlign: "right", wordBreak: "break-all" }}>{value}</dd>
    </div>
  );
}

const printButton: CSSProperties = {
  padding: "6px 14px",
  fontSize: 13,
  fontWeight: 600,
  borderRadius: 8,
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-text)",
  cursor: "pointer",
  fontFamily: "inherit",
};
