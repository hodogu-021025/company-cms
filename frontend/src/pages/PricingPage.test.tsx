import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
const free = { userId: 1, username: "me", fullName: "김고객", email: "me@star.com", phoneNumber: null, roles: ["ROLE_MEMBER"], plan: "FREE", billingCycle: "MONTHLY", subscribed: false, subscribedAt: null };
const auth = vi.hoisted(() => ({ refreshUser: vi.fn(() => Promise.resolve()), user: null as unknown, loading: false }));
vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({ user: auth.user, loading: auth.loading, refreshUser: auth.refreshUser }),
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
    auth.loading = false;
  });

  // 회원이 직원으로 바뀌어도 ROLE_MEMBER 는 남는다. 서버는 직원의 결제를 막으므로 구독 버튼 대신 안내를 보여 준다
  it("회원 권한이 남은 직원 계정에는 구독 버튼 대신 모든 기능 이용 안내를 보여 준다", () => {
    auth.user = { ...free, roles: ["ROLE_MEMBER", "ROLE_EMPLOYEE"] };
    renderPage();
    expect(screen.queryByRole("button", { name: "구독하기" })).toBeNull();
    expect(screen.getAllByText("모든 기능 이용 가능").length).toBeGreaterThan(0);
    expect(screen.getByText(/사원\/관리자 계정은 별도 구독 없이/)).toBeInTheDocument();
  });

  // 새로고침하면 로그인 정보가 늦게 들어온다: 그 사이엔 가입 버튼을 보여 주지 않고, 들어오면 이용 중인 주기(연간)로 맞춘다
  it("로그인 정보를 읽는 동안엔 가입 버튼을 숨기고, 연간 구독자는 연간 가격으로 보인다", () => {
    auth.user = null;
    auth.loading = true;
    const view = renderPage();
    expect(screen.queryByRole("link", { name: "회원가입하고 시작하기" })).toBeNull();

    auth.user = { ...free, plan: "PRO", billingCycle: "YEARLY", subscribed: true, subscribedAt: "2026-10-01T10:00:00" };
    auth.loading = false;
    view.rerender(
      <MemoryRouter>
        <PricingPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: /연간 결제/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "월간 결제" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "구독 해지하기" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "월간 결제로 변경" })).toBeNull();
  });

  it("해지는 끝났는데 내 정보를 다시 읽지 못해도 실패로 알리지 않는다", async () => {
    auth.user = { ...free, plan: "PRO", subscribed: true, subscribedAt: "2026-10-01T10:00:00" };
    auth.refreshUser.mockRejectedValueOnce(new Error("network"));
    billing.fetchQuote.mockResolvedValue({ plan: "FREE", billingCycle: "MONTHLY", amount: 0, refund: 0, periodStart: null, periodEnd: null });
    billing.cancelSubscription.mockResolvedValue({ refund: { id: 78 } });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "구독 해지하기" }));
    expect(nav.navigate).toHaveBeenCalledWith("/mypage/payments/78");
    expect(screen.queryByText(/처리에 실패했습니다/)).toBeNull();
    confirm.mockRestore();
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
    expect(confirm).toHaveBeenLastCalledWith(expect.stringContaining("남은 기간 24,910원이 결제한 수단으로 환불됩니다."));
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
