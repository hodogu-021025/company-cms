import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "../api/types";

const auth = vi.hoisted(() => ({ user: null as CurrentUser | null, logout: vi.fn(), refreshUser: vi.fn() }));
// 버튼 안 로딩 로고는 테마 컨텍스트가 필요하다. 여기서는 상태 표시로만 흉내 낸다
vi.mock("../components/LogoLoader", () => ({ LogoLoader: ({ label }: { label: string }) => <span role="status" aria-label={label} /> }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false, login: vi.fn(), logout: auth.logout, refreshUser: auth.refreshUser }) }));
vi.mock("../components/Header", () => ({ Header: () => null }));
const navigate = vi.hoisted(() => vi.fn());
vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => navigate };
});

const client = vi.hoisted(() => ({ apiJson: vi.fn() }));
vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return { ...actual, apiJson: client.apiJson };
});

import { ApiError } from "../api/client";
import { MyPage } from "./MyPage";

const member: CurrentUser = { userId: 1, username: "member01", fullName: "김회원", email: "member@star.com", phoneNumber: "010-1111-2222", roles: ["ROLE_MEMBER"], plan: "FREE", subscribed: false, billingCycle: "MONTHLY" };

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/mypage"]}>
      <MyPage />
    </MemoryRouter>,
  );
}

describe("MyPage 계정 탈퇴", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = member;
    auth.logout.mockResolvedValue(undefined);
    client.apiJson.mockResolvedValue(undefined);
  });

  it("회원은 계정 정보 카드에서 비밀번호를 넣고 탈퇴하면 로그아웃되어 첫 화면으로 간다", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "계정 탈퇴" }));
    const form = screen.getByRole("form", { name: "계정 탈퇴" });
    expect(form).toHaveTextContent("되돌릴 수 없습니다");
    const submit = screen.getByRole("button", { name: "탈퇴하기" });
    expect(submit).toBeDisabled();

    await userEvent.type(screen.getByLabelText("탈퇴 확인 비밀번호"), "secret123!");
    await userEvent.click(submit);
    expect(client.apiJson).toHaveBeenCalledWith("/users/me", { method: "DELETE", body: JSON.stringify({ password: "secret123!" }) });
    await waitFor(() => expect(auth.logout).toHaveBeenCalled());
    expect(navigate).toHaveBeenCalledWith("/", { replace: true });
  });

  it("비밀번호가 틀리면 서버 안내를 보여주고 계정은 남는다", async () => {
    client.apiJson.mockRejectedValue(new ApiError("비밀번호가 일치하지 않습니다.", 400));
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "계정 탈퇴" }));
    await userEvent.type(screen.getByLabelText("탈퇴 확인 비밀번호"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "탈퇴하기" }));
    expect(await screen.findByText("비밀번호가 일치하지 않습니다.")).toBeInTheDocument();
    expect(auth.logout).not.toHaveBeenCalled();
    // 취소하면 확인 단계가 접힌다
    await userEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(screen.queryByRole("form", { name: "계정 탈퇴" })).toBeNull();
    expect(screen.getByRole("button", { name: "계정 탈퇴" })).toBeInTheDocument();
  });

  it("직원·관리자 계정에는 탈퇴 버튼이 없다", () => {
    auth.user = { ...member, roles: ["ROLE_EMPLOYEE"] };
    renderPage();
    expect(screen.queryByRole("button", { name: "계정 탈퇴" })).toBeNull();
  });
});
