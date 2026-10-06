import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
const free = { userId: 1, username: "me", fullName: "김고객", email: "me@star.com", phoneNumber: null, roles: ["ROLE_MEMBER"], plan: "FREE", billingCycle: "MONTHLY", subscribed: false, subscribedAt: null };
const auth = vi.hoisted(() => ({ refreshUser: vi.fn(() => Promise.resolve()), user: null as unknown }));
vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({ user: auth.user, loading: false, refreshUser: auth.refreshUser }),
}));
const nav = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => nav.navigate };
});
const billing = vi.hoisted(() => ({ fetchQuote: vi.fn(), cancelSubscription: vi.fn() }));
vi.mock("../api/billing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/billing")>();
  return { ...actual, ...billing };
});

import { PricingPage } from "./PricingPage";

function renderPage() {
  return render(
    <MemoryRouter>
      <PricingPage />
    </MemoryRouter>,
  );
}

describe("PricingPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = free;
  });

  it("모의 결제라 실제 금액이 청구되지 않는다는 안내가 위쪽에 보인다", () => {
    renderPage();
    expect(screen.getByRole("note")).toHaveTextContent(/모의 결제.*실제 금액은 청구되지 않습니다/);
  });

  it("구독하기는 고른 플랜·주기로 결제창을 연다", async () => {
    renderPage();
    await userEvent.click(screen.getAllByRole("button", { name: "구독하기" })[0]);
    expect(nav.navigate).toHaveBeenCalledWith("/pricing/checkout?plan=lite&billing=monthly");

    await userEvent.click(screen.getByRole("button", { name: /연간 결제/ }));
    await userEvent.click(screen.getAllByRole("button", { name: "구독하기" })[1]);
    expect(nav.navigate).toHaveBeenLastCalledWith("/pricing/checkout?plan=pro&billing=yearly");
  });

  it("해지는 남은 기간 환불액을 보여 주고 확인해야 하며, 환불 영수증으로 간다", async () => {
    auth.user = { ...free, plan: "PRO", subscribed: true, subscribedAt: "2026-10-01T10:00:00" };
    billing.fetchQuote.mockResolvedValue({ plan: "FREE", billingCycle: "MONTHLY", amount: 0, refund: 24_910, periodStart: null, periodEnd: null });
    billing.cancelSubscription.mockResolvedValue({ refund: { id: 77 } });
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderPage();

    await userEvent.click(screen.getByRole("button", { name: "구독 해지하기" }));
    expect(confirm).toHaveBeenLastCalledWith(expect.stringContaining("남은 기간 24,910원이 결제한 카드로 환불됩니다."));
    expect(billing.cancelSubscription).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "구독 해지하기" }));
    expect(billing.cancelSubscription).toHaveBeenCalled();
    expect(auth.refreshUser).toHaveBeenCalled();
    expect(nav.navigate).toHaveBeenCalledWith("/mypage/payments/77");
    confirm.mockRestore();
  });

  it("해지에 실패하면 서버가 보낸 이유를 보여 준다", async () => {
    const { ApiError } = await import("../api/client");
    auth.user = { ...free, plan: "LITE", subscribed: true };
    billing.fetchQuote.mockRejectedValue(new ApiError("구독 중인 플랜이 없습니다.", 400));
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "구독 해지하기" }));
    expect(await screen.findByText("구독 중인 플랜이 없습니다.")).toBeInTheDocument();
  });
});
