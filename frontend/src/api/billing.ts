import { apiJson } from "./client";
import type { BillingCycle, PageResponse, SubscriptionPlan } from "./types";

// 모의 결제 (데모: 실제 돈은 오가지 않는다). 금액은 서버가 정하고, 카드는 테스트 카드 번호만 받는다
export type PaymentKind = "PAYMENT" | "REFUND";
export type PaymentReason = "NEW" | "CHANGE" | "RENEWAL" | "CANCEL" | "ADMIN";
// 결제 수단: 테스트 카드 또는 간편결제(모의 승인)
export type PaymentMethod = "CARD" | "KAKAOPAY" | "TOSSPAY";

export const METHOD_LABELS: Record<PaymentMethod, string> = { CARD: "신용·체크카드", KAKAOPAY: "카카오페이", TOSSPAY: "토스페이" };

export interface Payment {
  id: number;
  orderId: string;
  kind: PaymentKind;
  reason: PaymentReason;
  plan: SubscriptionPlan;
  billingCycle: BillingCycle;
  amount: number;
  method: PaymentMethod;
  cardBrand: string | null;
  cardLast4: string | null;
  approvalNo: string;
  // 결제가 덮는 이용 기간 (환불이면 null)
  periodStart: string | null;
  periodEnd: string | null;
  originalPaymentId: number | null;
  createdAt: string;
  buyerName: string;
  buyerEmail: string;
  // 이 결제를 환불했는지 / (관리자 화면) 지금 이용 중인 기간의 결제라 환불할 수 있는지
  refunded: boolean;
  refundable: boolean;
  // 환불된 결제의 환불 영수증 번호 (영수증 화면에서만 실린다)
  refundId?: number | null;
}

export interface Quote {
  plan: SubscriptionPlan;
  billingCycle: BillingCycle;
  amount: number;
  // 지금 구독의 남은 기간 환불액 (변경·해지 때)
  refund: number;
  periodStart: string | null;
  periodEnd: string | null;
}

// 카드 칸은 카드 결제일 때만 보낸다
export interface CheckoutForm {
  plan: SubscriptionPlan;
  billingCycle: BillingCycle;
  method: PaymentMethod;
  cardNumber?: string;
  expiry?: string;
  cvc?: string;
  holderName?: string;
}

export interface AdminPaymentSummary {
  month: string;
  paidAmount: number;
  paidCount: number;
  refundAmount: number;
  refundCount: number;
}

// 결제 화면의 테스트 카드 안내 (서버 TestCards 와 같은 목록)
export const TEST_CARDS: { number: string; label: string }[] = [
  { number: "4242 4242 4242 4242", label: "VISA · 승인" },
  { number: "5555 5555 5555 4444", label: "MASTER · 승인" },
  { number: "4000 0000 0000 0002", label: "거절 (한도 초과)" },
  { number: "4000 0000 0000 9995", label: "거절 (잔액 부족)" },
];

// 테스트 카드 번호인지 (띄어쓰기·하이픈 무시). 결제 화면은 아닌 번호를 서버로 보내지 않는다 (실제 카드 번호가 브라우저 밖으로 나가지 않게)
export function isTestCardNumber(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return TEST_CARDS.some((card) => card.number.replace(/\D/g, "") === digits);
}

export const REASON_LABELS: Record<PaymentReason, string> = {
  NEW: "신규 구독",
  CHANGE: "플랜 변경",
  RENEWAL: "자동 갱신",
  CANCEL: "구독 해지",
  ADMIN: "관리자 환불",
};

export function fetchQuote(plan: SubscriptionPlan, billingCycle: BillingCycle): Promise<Quote> {
  return apiJson<Quote>(`/users/me/billing/quote?plan=${plan}&billingCycle=${billingCycle}`);
}

export function checkout(form: CheckoutForm): Promise<{ payment: Payment; refund: Payment | null }> {
  return apiJson(`/users/me/billing/checkout`, { method: "POST", body: JSON.stringify(form) });
}

export function cancelSubscription(): Promise<{ refund: Payment | null }> {
  return apiJson(`/users/me/billing/cancel`, { method: "POST" });
}

export function fetchMyPayments(page: number): Promise<PageResponse<Payment>> {
  return apiJson<PageResponse<Payment>>(`/users/me/billing/payments?page=${page}`);
}

export function fetchMyPayment(id: number): Promise<Payment> {
  return apiJson<Payment>(`/users/me/billing/payments/${id}`);
}

export function fetchAdminPayments(page: number, kind: PaymentKind | "", q: string): Promise<PageResponse<Payment>> {
  const params = new URLSearchParams({ page: String(page) });
  if (kind) params.set("kind", kind);
  if (q) params.set("q", q);
  return apiJson<PageResponse<Payment>>(`/admin/payments?${params}`);
}

export function fetchAdminPayment(id: number): Promise<Payment> {
  return apiJson<Payment>(`/admin/payments/${id}`);
}

export function fetchAdminPaymentSummary(): Promise<AdminPaymentSummary> {
  return apiJson<AdminPaymentSummary>(`/admin/payments/summary`);
}

// 관리자 환불 확인창의 예상 환불액 (지금 환불하면 돌려줄 남은 기간 금액)
export function fetchAdminRefundQuote(id: number): Promise<{ amount: number }> {
  return apiJson(`/admin/payments/${id}/refund-quote`);
}

export function adminRefund(id: number): Promise<{ refund: Payment | null }> {
  return apiJson(`/admin/payments/${id}/refund`, { method: "POST" });
}

// 카드 번호 입력을 4자리씩 띄운다: "4242424242424242" → "4242 4242 4242 4242"
export function formatCardNumber(input: string): string {
  return input.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");
}

// 유효기간 입력을 MM/YY 로: "1230" → "12/30"
export function formatExpiry(input: string): string {
  const digits = input.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

// 유효기간(MM/YY) 확인: 문제가 있으면 안내 문구, 괜찮으면 null. 서버(BillingService.verifyCard)와 같은 기준이며,
// 다 입력하기 전(5글자 미만)에는 묻지 않는다
export function expiryProblem(expiry: string, today: Date = new Date()): string | null {
  const m = /^(\d{2})\/(\d{2})$/.exec(expiry);
  if (!m) return null;
  const month = Number(m[1]);
  if (month < 1 || month > 12) return "유효기간의 월은 01~12로 입력해주세요.";
  const year = 2000 + Number(m[2]);
  if (year * 12 + month < today.getFullYear() * 12 + today.getMonth() + 1) return "유효기간이 지난 카드입니다.";
  return null;
}

// 영수증·목록의 결제 수단 표시: "VISA •••• 4242" / "카카오페이"
export function cardLabel(p: Pick<Payment, "cardBrand" | "cardLast4"> & { method?: PaymentMethod }): string {
  if (p.method === "KAKAOPAY" || p.method === "TOSSPAY") return METHOD_LABELS[p.method];
  return p.cardBrand && p.cardLast4 ? `${p.cardBrand} •••• ${p.cardLast4}` : "기존 구독 (카드 정보 없음)";
}

// 입력 중인 카드 번호의 카드사 (미리보기용): 4 로 시작하면 VISA, 51~55 면 MASTER
export function detectBrand(cardNumber: string): string | null {
  const digits = cardNumber.replace(/\D/g, "");
  if (digits.startsWith("4")) return "VISA";
  if (/^5[1-5]/.test(digits)) return "MASTER";
  return null;
}

// 금액 표시: 0원도 "0원" 으로 (요금표의 formatPrice 는 0 을 "무료" 로 쓴다)
export function formatWon(amount: number): string {
  return `${amount.toLocaleString("ko-KR")}원`;
}
