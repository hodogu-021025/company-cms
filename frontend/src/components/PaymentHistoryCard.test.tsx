import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./LogoLoader", () => ({ LogoLoader: () => null }));
const api = vi.hoisted(() => ({ fetchMyPayments: vi.fn() }));
vi.mock("../api/billing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/billing")>();
  return { ...actual, ...api };
});

import { PaymentHistoryCard } from "./PaymentHistoryCard";

function renderCard() {
  return render(
    <MemoryRouter>
      <PaymentHistoryCard />
    </MemoryRouter>,
  );
}

describe("PaymentHistoryCard", () => {
  beforeEach(() => vi.clearAllMocks());

  it("결제·환불을 최신순으로 보여 주고 줄마다 영수증으로 간다", async () => {
    api.fetchMyPayments.mockResolvedValue({
      content: [
        { id: 3, kind: "REFUND", reason: "CANCEL", plan: "PRO", billingCycle: "MONTHLY", amount: 24_910, createdAt: "2026-10-06T11:00:00", refunded: false },
        { id: 2, kind: "PAYMENT", reason: "NEW", plan: "PRO", billingCycle: "MONTHLY", amount: 29_900, createdAt: "2026-10-01T10:00:00", refunded: true },
      ],
      page: 0,
      size: 10,
      totalElements: 2,
      totalPages: 1,
    });
    renderCard();
    const links = await screen.findAllByRole("link");
    expect(api.fetchMyPayments).toHaveBeenCalledWith(0);
    expect(links[0]).toHaveAttribute("href", "/mypage/payments/3");
    // 환불은 영수증·관리자 화면과 같이 "- 금액"
    expect(links[0]).toHaveTextContent("- 24,910원");
    expect(links[1]).toHaveTextContent("신규 구독 · 환불됨");
  });

  it("내역이 없으면 요금제로 안내한다", async () => {
    api.fetchMyPayments.mockResolvedValue({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
    renderCard();
    expect(await screen.findByRole("link", { name: "요금제 보기" })).toHaveAttribute("href", "/pricing");
  });
});
