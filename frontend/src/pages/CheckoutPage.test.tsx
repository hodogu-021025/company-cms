import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
const member = { userId: 1, username: "me", fullName: "김고객", email: "me@star.com", phoneNumber: null, roles: ["ROLE_MEMBER"], plan: "FREE", billingCycle: "MONTHLY", subscribed: false };
const auth = vi.hoisted(() => ({ refreshUser: vi.fn(() => Promise.resolve()), user: null as unknown }));
vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({ user: auth.user, loading: false, refreshUser: auth.refreshUser }),
}));
const billing = vi.hoisted(() => ({ fetchQuote: vi.fn(), checkout: vi.fn() }));
vi.mock("../api/billing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/billing")>();
  return { ...actual, ...billing };
});

import { ApiError } from "../api/client";
import { CheckoutPage } from "./CheckoutPage";

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/pricing/checkout" element={<CheckoutPage />} />
        <Route path="/pricing" element={<div>요금제 화면</div>} />
        <Route path="/mypage/payments/:id" element={<div>영수증 화면</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function fillCard(cardLabel: string) {
  await userEvent.click(screen.getByRole("button", { name: cardLabel }));
  await userEvent.type(screen.getByLabelText("유효기간 (MM/YY)"), "1230");
  await userEvent.type(screen.getByLabelText("CVC"), "123");
}

const agree = () => userEvent.click(screen.getByRole("checkbox", { name: /결제에 동의합니다/ }));

describe("CheckoutPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = member;
    billing.fetchQuote.mockResolvedValue({ plan: "PRO", billingCycle: "YEARLY", amount: 304_800, refund: 0, periodStart: "2026-10-06T10:00:00", periodEnd: "2027-10-06T10:00:00" });
  });

  it("주문 요약에 이용 기간·정가·연간 할인·결제 금액을 보여 주고, 테스트 카드로 결제하면 영수증으로 간다", async () => {
    billing.checkout.mockResolvedValue({ payment: { id: 5 }, refund: null });
    renderAt("/pricing/checkout?plan=pro&billing=yearly");

    const summary = await screen.findByRole("complementary", { name: "주문 요약" });
    expect(await within(summary).findByText("2026-10-06 ~ 2027-10-06")).toBeInTheDocument();
    // 정가 29,900 × 12 = 358,800 / 할인 54,000
    expect(within(summary).getByText("358,800원")).toBeInTheDocument();
    expect(within(summary).getByText("- 54,000원")).toBeInTheDocument();
    expect(billing.fetchQuote).toHaveBeenCalledWith("PRO", "YEARLY");
    expect(screen.getByRole("note")).toHaveTextContent("실제 카드 번호는 입력하지 마세요");

    const pay = screen.getByRole("button", { name: "304,800원 결제하기" });
    await fillCard("VISA · 승인");
    expect(screen.getByLabelText("카드 번호")).toHaveValue("4242 4242 4242 4242");
    expect(screen.getByLabelText("유효기간 (MM/YY)")).toHaveValue("12/30");
    // 동의하기 전에는 결제할 수 없다
    expect(pay).toBeDisabled();
    await agree();
    await userEvent.click(pay);

    expect(billing.checkout).toHaveBeenCalledWith({
      plan: "PRO",
      billingCycle: "YEARLY",
      method: "CARD",
      cardNumber: "4242 4242 4242 4242",
      expiry: "12/30",
      cvc: "123",
      holderName: "김고객",
    });
    expect(auth.refreshUser).toHaveBeenCalled();
    expect(await screen.findByText("영수증 화면")).toBeInTheDocument();
  });

  it("카카오페이를 고르면 모의 결제창에서 승인해야 결제되고, 취소하면 아무것도 하지 않는다", async () => {
    billing.fetchQuote.mockResolvedValue({ plan: "LITE", billingCycle: "MONTHLY", amount: 9_900, refund: 0, periodStart: null, periodEnd: null });
    billing.checkout.mockResolvedValue({ payment: { id: 8 }, refund: null });
    renderAt("/pricing/checkout?plan=lite&billing=monthly");
    await screen.findByText("결제 금액");

    await userEvent.click(screen.getByRole("radio", { name: /카카오페이/ }));
    expect(screen.getByRole("radio", { name: /카카오페이/ })).toHaveAttribute("aria-checked", "true");
    // 간편결제는 카드 칸이 없다
    expect(screen.queryByLabelText("카드 번호")).toBeNull();
    await agree();

    await userEvent.click(screen.getByRole("button", { name: "9,900원 카카오페이로 결제하기" }));
    const dialog = screen.getByRole("dialog", { name: "카카오페이 결제" });
    expect(dialog).toHaveTextContent("모의 결제창");
    await userEvent.click(within(dialog).getByRole("button", { name: "취소" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(billing.checkout).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "9,900원 카카오페이로 결제하기" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "카카오페이 결제" })).getByRole("button", { name: "결제 승인" }));
    expect(billing.checkout).toHaveBeenCalledWith({ plan: "LITE", billingCycle: "MONTHLY", method: "KAKAOPAY" });
    expect(await screen.findByText("영수증 화면")).toBeInTheDocument();
  });

  it("결제는 됐는데 내 정보를 다시 읽지 못해도 결제 실패로 알리지 않고 영수증으로 간다", async () => {
    billing.checkout.mockResolvedValue({ payment: { id: 6 }, refund: null });
    auth.refreshUser.mockRejectedValueOnce(new Error("network"));
    renderAt("/pricing/checkout?plan=pro&billing=yearly");
    await screen.findByRole("button", { name: "304,800원 결제하기" });
    await fillCard("VISA · 승인");
    await agree();
    await userEvent.click(screen.getByRole("button", { name: "304,800원 결제하기" }));
    expect(await screen.findByText("영수증 화면")).toBeInTheDocument();
    expect(screen.queryByText(/결제에 실패했습니다/)).toBeNull();
  });

  it("결제 금액을 못 읽으면 다시 시도할 수 있다", async () => {
    billing.fetchQuote.mockRejectedValueOnce(new Error("network"));
    renderAt("/pricing/checkout?plan=pro&billing=yearly");
    await userEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    expect(await screen.findByRole("button", { name: "304,800원 결제하기" })).toBeInTheDocument();
    expect(billing.fetchQuote).toHaveBeenCalledTimes(2);
  });

  it("유효기간의 월이 틀렸거나 지난 날짜면 결제 버튼을 막고 칸 아래에 알린다", async () => {
    renderAt("/pricing/checkout?plan=pro&billing=yearly");
    const pay = await screen.findByRole("button", { name: "304,800원 결제하기" });
    await userEvent.click(screen.getByRole("button", { name: "VISA · 승인" }));
    await userEvent.type(screen.getByLabelText("CVC"), "123");
    await agree();
    await userEvent.type(screen.getByLabelText("유효기간 (MM/YY)"), "1330");
    expect(screen.getByText("유효기간의 월은 01~12로 입력해주세요.")).toBeInTheDocument();
    expect(pay).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("유효기간 (MM/YY)"));
    await userEvent.type(screen.getByLabelText("유효기간 (MM/YY)"), "0120");
    expect(screen.getByText("유효기간이 지난 카드입니다.")).toBeInTheDocument();
    expect(pay).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("유효기간 (MM/YY)"));
    await userEvent.type(screen.getByLabelText("유효기간 (MM/YY)"), "1230");
    expect(pay).toBeEnabled();
  });

  it("결제 수단은 화살표 키로 고르고, 간편결제 승인 창이 열리면 승인 버튼에 포커스가 가고 닫히면 돌아온다", async () => {
    renderAt("/pricing/checkout?plan=pro&billing=yearly");
    await screen.findByRole("button", { name: "304,800원 결제하기" });
    const card = screen.getByRole("radio", { name: /신용·체크카드/ });
    card.focus();
    await userEvent.keyboard("{ArrowRight}");
    const kakao = screen.getByRole("radio", { name: /카카오페이/ });
    expect(kakao).toHaveAttribute("aria-checked", "true");
    expect(kakao).toHaveFocus();
    expect(card).toHaveAttribute("tabindex", "-1");

    await agree();
    const pay = screen.getByRole("button", { name: /카카오페이로 결제하기/ });
    await userEvent.click(pay);
    const dialog = screen.getByRole("dialog", { name: "카카오페이 결제" });
    expect(within(dialog).getByRole("button", { name: "결제 승인" })).toHaveFocus();
    // Tab 은 창 안에서만 돈다
    await userEvent.tab();
    expect(within(dialog).getByRole("button", { name: "취소" })).toHaveFocus();
    await userEvent.tab();
    expect(within(dialog).getByRole("button", { name: "결제 승인" })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole("button", { name: "취소" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(pay).toHaveFocus();
  });

  it("회원 권한이 남은 직원 계정은 결제 화면 대신 안내를 본다", async () => {
    auth.user = { ...member, roles: ["ROLE_MEMBER", "ROLE_EMPLOYEE"] };
    renderAt("/pricing/checkout?plan=pro&billing=yearly");
    expect(screen.getByText(/사원\/관리자 계정은 별도 구독 없이/)).toBeInTheDocument();
    expect(billing.fetchQuote).not.toHaveBeenCalled();
  });

  it("토스페이도 같은 방식으로 결제한다", async () => {
    billing.fetchQuote.mockResolvedValue({ plan: "LITE", billingCycle: "MONTHLY", amount: 9_900, refund: 0, periodStart: null, periodEnd: null });
    billing.checkout.mockResolvedValue({ payment: { id: 9 }, refund: null });
    renderAt("/pricing/checkout?plan=lite&billing=monthly");
    await screen.findByText("결제 금액");
    await userEvent.click(screen.getByRole("radio", { name: /토스페이/ }));
    await agree();
    await userEvent.click(screen.getByRole("button", { name: "9,900원 토스페이로 결제하기" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "토스페이 결제" })).getByRole("button", { name: "결제 승인" }));
    expect(billing.checkout).toHaveBeenCalledWith({ plan: "LITE", billingCycle: "MONTHLY", method: "TOSSPAY" });
  });

  it("거절 카드면 카드사 거절 이유를 보여 주고 그대로 머문다", async () => {
    billing.checkout.mockRejectedValue(new ApiError("카드사에서 승인을 거절했습니다. (한도 초과)", 400));
    renderAt("/pricing/checkout?plan=lite&billing=monthly");
    await screen.findByText("결제 금액");
    await fillCard("거절 (한도 초과)");
    await agree();
    await userEvent.click(screen.getByRole("button", { name: /결제하기/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("한도 초과");
    expect(auth.refreshUser).not.toHaveBeenCalled();
  });

  it("테스트 카드가 아닌 16자리 번호는 서버로 보내지 않고 칸 아래에 알린다", async () => {
    renderAt("/pricing/checkout?plan=lite&billing=monthly");
    await screen.findByText("결제 금액");
    await userEvent.type(screen.getByLabelText("카드 번호"), "1234567812345678");
    await userEvent.type(screen.getByLabelText("유효기간 (MM/YY)"), "1230");
    await userEvent.type(screen.getByLabelText("CVC"), "123");
    await agree();
    expect(screen.getByLabelText("카드 번호")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("테스트 카드 번호만 사용할 수 있습니다");
    const pay = screen.getByRole("button", { name: /결제하기/ });
    expect(pay).toBeDisabled();
    await userEvent.click(pay);
    expect(billing.checkout).not.toHaveBeenCalled();

    // 테스트 카드로 바꾸면 안내가 사라지고 결제할 수 있다
    await userEvent.click(screen.getByRole("button", { name: "VISA · 승인" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: /결제하기/ })).toBeEnabled();
  });

  it("구독 중이면 남은 기간 환불액을 함께 보여 준다", async () => {
    auth.user = { ...member, plan: "LITE", subscribed: true };
    billing.fetchQuote.mockResolvedValue({ plan: "PRO", billingCycle: "MONTHLY", amount: 29_900, refund: 4_950, periodStart: null, periodEnd: null });
    renderAt("/pricing/checkout?plan=pro&billing=monthly");
    expect(await screen.findByText("- 4,950원")).toBeInTheDocument();
  });

  it("이미 이용 중인 플랜·주기면 결제하지 않고, 없는 플랜이면 요금제로 돌려보낸다", async () => {
    auth.user = { ...member, plan: "PRO", billingCycle: "MONTHLY", subscribed: true };
    const { unmount } = renderAt("/pricing/checkout?plan=pro&billing=monthly");
    expect(screen.getByText(/이미 PRO 플랜 · 월간 결제를 이용 중입니다/)).toBeInTheDocument();
    expect(billing.fetchQuote).not.toHaveBeenCalled();
    unmount();

    renderAt("/pricing/checkout?plan=free");
    expect(screen.getByText("요금제 화면")).toBeInTheDocument();
  });
});
