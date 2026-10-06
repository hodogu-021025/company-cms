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
// 결제 내역 카드는 PaymentHistoryCard 를 따로 시험한다 (여기서는 서버를 부르지 않게)
vi.mock("../components/PaymentHistoryCard", () => ({ PaymentHistoryCard: () => null }));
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

// 이메일을 다른 주소로 바꾸면 회원가입과 같은 인증(코드 발송 → 확인)을 거쳐야 저장된다
describe("MyPage 이메일 변경", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = member;
    auth.refreshUser.mockResolvedValue(undefined);
    client.apiJson.mockImplementation((path: string) => {
      if (path === "/auth/email/send-code") return Promise.resolve({ message: "인증코드를 보냈습니다.\n메일함을 확인해주세요." });
      if (path === "/auth/email/verify") return Promise.resolve({ token: "verified-token" });
      return Promise.resolve(undefined);
    });
  });

  it("이메일을 그대로 두면 인증 버튼 없이 저장한다", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "정보 수정" }));
    expect(screen.queryByRole("button", { name: "인증코드 발송" })).toBeNull();
    await userEvent.clear(screen.getByLabelText("이름"));
    await userEvent.type(screen.getByLabelText("이름"), "새 이름");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(client.apiJson).toHaveBeenCalledWith("/users/me", {
        method: "PUT",
        body: JSON.stringify({ fullName: "새 이름", email: "member@star.com", phoneNumber: "010-1111-2222", emailVerificationToken: null, currentPassword: null }),
      }),
    );
  });

  it("이메일을 바꾸면 인증코드를 받아 확인해야 저장되고, 요청에 토큰이 실린다", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "정보 수정" }));
    const emailBox = screen.getByLabelText("이메일");
    await userEvent.clear(emailBox);
    await userEvent.type(emailBox, "new@star.com");
    expect(screen.getByText("바뀐 이메일은 인증을 거쳐야 저장됩니다.")).toBeInTheDocument();

    // 인증 전에 저장하면 안내만 하고 보내지 않는다
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(screen.getByText("이메일 인증을 완료해주세요.")).toBeInTheDocument();
    expect(client.apiJson).not.toHaveBeenCalledWith("/users/me", expect.anything());

    await userEvent.click(screen.getByRole("button", { name: "인증코드 발송" }));
    expect(client.apiJson).toHaveBeenCalledWith("/auth/email/send-code", { method: "POST", body: JSON.stringify({ email: "new@star.com" }) });
    await userEvent.type(await screen.findByLabelText(/인증코드/), "123456");
    await userEvent.click(screen.getByRole("button", { name: "확인" }));
    expect(client.apiJson).toHaveBeenCalledWith("/auth/email/verify", { method: "POST", body: JSON.stringify({ email: "new@star.com", code: "123456" }) });
    await screen.findByRole("status", { name: "이메일 인증 완료" });

    // 이메일을 바꿀 때는 현재 비밀번호도 받는다
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(screen.getByText("이메일을 바꾸려면 현재 비밀번호를 입력해주세요.")).toBeInTheDocument();
    expect(client.apiJson).not.toHaveBeenCalledWith("/users/me", expect.anything());
    await userEvent.type(screen.getByLabelText("현재 비밀번호", { selector: "#profile-emailPassword" }), "mypass1234");

    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(client.apiJson).toHaveBeenCalledWith("/users/me", {
        method: "PUT",
        body: JSON.stringify({ fullName: "김회원", email: "new@star.com", phoneNumber: "010-1111-2222", emailVerificationToken: "verified-token", currentPassword: "mypass1234" }),
      }),
    );
  });
});
