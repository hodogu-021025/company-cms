import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
const auth = vi.hoisted(() => ({ refreshUser: vi.fn(() => Promise.resolve()) }));
vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    user: { userId: 1, username: "me", fullName: "김고객", email: "me@star.com", phoneNumber: null, roles: ["ROLE_MEMBER"], plan: "FREE", billingCycle: "MONTHLY", subscribed: false, subscribedAt: null },
    loading: false,
    refreshUser: auth.refreshUser,
  }),
}));
const client = vi.hoisted(() => ({ apiJson: vi.fn() }));
vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return { ...actual, apiJson: client.apiJson };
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
    client.apiJson.mockResolvedValue(undefined);
  });

  it("실제 결제가 없다는 안내가 위쪽에 보인다", () => {
    renderPage();
    expect(screen.getAllByText(/실제 결제는 이루어지지 않습니다/).length).toBeGreaterThan(0);
  });

  it("구독하기는 플랜·주기·금액을 보여 주고 확인해야 바뀐다", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderPage();
    const buttons = screen.getAllByRole("button", { name: "구독하기" });
    await userEvent.click(buttons[0]);
    expect(confirm).toHaveBeenLastCalledWith(expect.stringMatching(/플랜 · 월간 결제 · 월 .+원\n구독할까요\?/));
    expect(client.apiJson).not.toHaveBeenCalled();

    await userEvent.click(buttons[0]);
    expect(client.apiJson).toHaveBeenCalledWith("/users/me/subscribe", expect.objectContaining({ method: "POST" }));
    confirm.mockRestore();
  });

  it("실패하면 서버가 보낸 이유를 보여 준다", async () => {
    const { ApiError } = await import("../api/client");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    client.apiJson.mockRejectedValue(new ApiError("직원·관리자 계정은 구독을 바꿀 수 없습니다.", 403));
    renderPage();
    await userEvent.click(screen.getAllByRole("button", { name: "구독하기" })[0]);
    expect(await screen.findByText("직원·관리자 계정은 구독을 바꿀 수 없습니다.")).toBeInTheDocument();
  });
});
