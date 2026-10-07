import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));
const api = vi.hoisted(() => ({ fetchAdminPayments: vi.fn(), fetchAdminPaymentSummary: vi.fn(), adminRefund: vi.fn(), fetchAdminRefundQuote: vi.fn() }));
vi.mock("../../api/billing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/billing")>();
  return { ...actual, ...api };
});

import { PaymentAdminPage } from "./PaymentAdminPage";

const base = {
  plan: "PRO",
  billingCycle: "MONTHLY",
  cardBrand: "VISA",
  cardLast4: "4242",
  approvalNo: "12345678",
  periodStart: "2026-10-01T10:00:00",
  periodEnd: "2026-11-01T10:00:00",
  originalPaymentId: null,
  createdAt: "2026-10-01T10:00:00",
  buyerName: "김고객",
  buyerEmail: "me@star.com",
  refunded: false,
  refundable: false,
};

function page(content: unknown[]) {
  return { content, page: 0, size: 10, totalElements: content.length, totalPages: 1 };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <PaymentAdminPage />
    </MemoryRouter>,
  );
}

describe("PaymentAdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchAdminPaymentSummary.mockResolvedValue({ month: "2026-10", paidAmount: 39_800, paidCount: 2, refundAmount: 0, refundCount: 0 });
    api.fetchAdminPayments.mockResolvedValue(
      page([
        { ...base, id: 2, orderId: "STAR-B", kind: "PAYMENT", reason: "NEW", amount: 29_900, refundable: true },
        { ...base, id: 1, orderId: "STAR-A", kind: "REFUND", reason: "CANCEL", plan: "LITE", amount: 9_900, periodStart: null, periodEnd: null },
      ]),
    );
    api.adminRefund.mockResolvedValue({ refund: { amount: 24_910 } });
    api.fetchAdminRefundQuote.mockResolvedValue({ amount: 24_920 });
  });

  it("목록을 못 읽으면 다시 시도할 수 있고, 다시 읽히면 오류가 사라진다", async () => {
    const { ApiError } = await import("../../api/client");
    api.fetchAdminPayments.mockRejectedValueOnce(new ApiError("일시적인 오류", 500));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.queryByText("일시적인 오류")).toBeNull();
  });

  it("이번 달 합계와 거래 목록을 보여 주고, 0원도 0원으로 쓴다", async () => {
    renderPage();
    const table = await screen.findByRole("table");
    expect(within(table).getByRole("link", { name: "STAR-B" })).toHaveAttribute("href", "/admin/payments/2");
    expect(within(table).getByText("- 9,900원")).toBeInTheDocument();
    expect(within(table).getByText("구독 해지")).toBeInTheDocument();
    const summary = screen.getByLabelText("이번 달 합계");
    expect(within(summary).getAllByText("39,800원")).toHaveLength(2);
    expect(within(summary).getByText("0원")).toBeInTheDocument();
  });

  it("구분을 고르면 첫 페이지부터 다시 읽는다", async () => {
    renderPage();
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "환불" , pressed: false }));
    await waitFor(() => expect(api.fetchAdminPayments).toHaveBeenLastCalledWith(0, "REFUND", ""));
  });

  it("이용 중인 기간의 결제는 확인 뒤 환불하고 결과를 알린다", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();
    const table = await screen.findByRole("table");
    await userEvent.click(within(table).getByRole("button", { name: "환불" }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("STAR-B"));
    // 확인창에 예상 환불액을 보여 준다
    expect(api.fetchAdminRefundQuote).toHaveBeenCalledWith(2);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("남은 기간 약 24,920원을 환불하고"));
    expect(api.adminRefund).toHaveBeenCalledWith(2);
    expect(await screen.findByRole("status")).toHaveTextContent("24,910원을 환불하고 구독을 해지했습니다.");
    confirm.mockRestore();
  });
});
