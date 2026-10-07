import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
const api = vi.hoisted(() => ({ fetchMyPayment: vi.fn(), fetchAdminPayment: vi.fn() }));
vi.mock("../api/billing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/billing")>();
  return { ...actual, ...api };
});

import { ApiError } from "../api/client";
import { PaymentReceiptPage } from "./PaymentReceiptPage";

const payment = {
  id: 5,
  orderId: "STAR20261006100000-ABCDEF",
  kind: "PAYMENT",
  reason: "NEW",
  plan: "PRO",
  billingCycle: "YEARLY",
  amount: 304_800,
  cardBrand: "VISA",
  cardLast4: "4242",
  approvalNo: "12345678",
  periodStart: "2026-10-06T10:00:00",
  periodEnd: "2027-10-06T10:00:00",
  originalPaymentId: null,
  createdAt: "2026-10-06T10:00:00",
  buyerName: "김고객",
  buyerEmail: "me@star.com",
  refunded: false,
  refundable: false,
};

function renderAt(state?: unknown) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: "/mypage/payments/5", state }]}>
      <Routes>
        <Route path="/mypage/payments/:id" element={<PaymentReceiptPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("PaymentReceiptPage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("내 결제의 영수증을 보여 주고, 막 결제했으면 완료 안내를 띄운다", async () => {
    api.fetchMyPayment.mockResolvedValue(payment);
    renderAt({ justPaid: true, refundId: 4 });
    expect(await screen.findByText("결제 영수증")).toBeInTheDocument();
    expect(api.fetchMyPayment).toHaveBeenCalledWith(5);
    expect(screen.getByText("304,800원")).toBeInTheDocument();
    expect(screen.getByText("VISA •••• 4242")).toBeInTheDocument();
    expect(screen.getByText("2026-10-06 ~ 2027-10-06")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("결제가 완료되었습니다. PRO 플랜을 바로 이용할 수 있습니다.");
    expect(screen.getByText("결제 수단")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "기존 구독 환불 영수증" })).toHaveAttribute("href", "/mypage/payments/4");
    expect(screen.getByRole("button", { name: "인쇄" })).toBeInTheDocument();
  });

  it("간편결제는 카드 대신 결제 수단 이름을 보여 준다", async () => {
    api.fetchMyPayment.mockResolvedValue({ ...payment, method: "KAKAOPAY", cardBrand: null, cardLast4: null });
    renderAt();
    expect(await screen.findByText("카카오페이")).toBeInTheDocument();
    expect(screen.queryByText(/카드 정보 없음/)).toBeNull();
  });

  it("환불은 환불 영수증으로, 남의 결제는 찾을 수 없다고 보여 준다", async () => {
    api.fetchMyPayment.mockResolvedValueOnce({ ...payment, kind: "REFUND", reason: "CANCEL", amount: 24_910, periodStart: null, periodEnd: null });
    const { unmount } = renderAt();
    expect(await screen.findByText("환불 영수증")).toBeInTheDocument();
    expect(screen.getByText("구독 해지")).toBeInTheDocument();
    unmount();

    // 환불 영수증 ↔ 원래 결제 영수증
    api.fetchMyPayment.mockResolvedValueOnce({ ...payment, id: 9, kind: "REFUND", reason: "CANCEL", amount: 24_910, originalPaymentId: 5, periodStart: null, periodEnd: null });
    const second = renderAt();
    expect(await screen.findByRole("link", { name: "원래 결제 영수증" })).toHaveAttribute("href", "/mypage/payments/5");
    second.unmount();
    api.fetchMyPayment.mockResolvedValueOnce({ ...payment, refunded: true, refundId: 9 });
    const third = renderAt();
    expect(await screen.findByRole("link", { name: "환불 영수증" })).toHaveAttribute("href", "/mypage/payments/9");
    third.unmount();

    api.fetchMyPayment.mockRejectedValueOnce(new ApiError("결제 내역을 찾을 수 없습니다.", 404));
    renderAt();
    expect(await screen.findByText("결제 내역을 찾을 수 없습니다.")).toBeInTheDocument();
  });

  it("주소의 번호가 숫자가 아니면 묻지 않고 찾을 수 없다고 보여 준다", async () => {
    render(
      <MemoryRouter initialEntries={["/mypage/payments/abc"]}>
        <Routes>
          <Route path="/mypage/payments/:id" element={<PaymentReceiptPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText("결제 내역을 찾을 수 없습니다.")).toBeInTheDocument();
    expect(api.fetchMyPayment).not.toHaveBeenCalled();
  });
});
