import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../theme/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme: () => {} }) }));
vi.mock("../components/Header", () => ({ Header: () => null }));

const client = vi.hoisted(() => ({ apiJson: vi.fn() }));
vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return { ...actual, apiJson: client.apiJson };
});

import { ApiError } from "../api/client";
import { FindIdPage } from "./FindIdPage";
import { ResetPasswordPage } from "./ResetPasswordPage";

describe("FindIdPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    client.apiJson.mockResolvedValue({ message: "가입된 이메일이면 아이디를 보냈습니다.\n메일함을 확인해주세요." });
    render(
      <MemoryRouter>
        <FindIdPage />
      </MemoryRouter>,
    );
  });

  it("이메일을 보내면 서버 안내문을 보여주고 로그인 링크로 이어진다", async () => {
    const button = screen.getByRole("button", { name: "아이디 보내기" });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText("이메일"), "me@star.com");
    await userEvent.click(button);
    expect(client.apiJson).toHaveBeenCalledWith("/auth/find-id", expect.objectContaining({ method: "POST", body: JSON.stringify({ email: "me@star.com" }) }));
    expect(await screen.findByRole("status")).toHaveTextContent("가입된 이메일이면 아이디를 보냈습니다.");
    expect(screen.getByRole("link", { name: "로그인으로" })).toHaveAttribute("href", "/login");
    expect(screen.queryByLabelText("이메일")).toBeNull();
  });

  it("서버 오류 문구를 그대로 보여준다", async () => {
    client.apiJson.mockRejectedValue(new ApiError("요청이 너무 많습니다. 한 시간 뒤에 다시 시도해주세요.", 429));
    await userEvent.type(screen.getByLabelText("이메일"), "me@star.com");
    await userEvent.click(screen.getByRole("button", { name: "아이디 보내기" }));
    expect(await screen.findByText("요청이 너무 많습니다. 한 시간 뒤에 다시 시도해주세요.")).toBeInTheDocument();
  });
});

describe("ResetPasswordPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    client.apiJson.mockImplementation((path: string, options?: RequestInit) => {
      if (path === "/auth/password/send-code") return Promise.resolve({ message: "아이디와 이메일이 맞으면 인증코드를 보냈습니다.\n메일함을 확인해주세요." });
      if (path === "/auth/password/verify") {
        const body = JSON.parse(options?.body as string);
        return body.code === "123456" ? Promise.resolve({ token: "reset-token" }) : Promise.reject(new ApiError("인증코드가 올바르지 않습니다. (남은 횟수 4회)", 400));
      }
      if (path === "/auth/password/reset") return Promise.resolve({ message: "비밀번호가 바뀌었습니다.\n새 비밀번호로 로그인해주세요." });
      return Promise.reject(new Error("unexpected " + path));
    });
    render(
      <MemoryRouter>
        <ResetPasswordPage />
      </MemoryRouter>,
    );
  });

  it("아이디·이메일로 코드를 받고, 맞히면 새 비밀번호 칸이 열리고, 바꾸면 안내와 로그인 링크가 나온다", async () => {
    const send = screen.getByRole("button", { name: "인증코드 발송" });
    expect(send).toBeDisabled();
    await userEvent.type(screen.getByLabelText("아이디"), "tester");
    await userEvent.type(screen.getByLabelText("이메일"), "me@star.com");
    expect(send).toBeEnabled();
    // 새 비밀번호 칸은 인증 전에는 없다
    expect(screen.queryByLabelText("새 비밀번호")).toBeNull();

    await userEvent.click(send);
    expect(client.apiJson).toHaveBeenCalledWith("/auth/password/send-code", expect.objectContaining({ body: JSON.stringify({ username: "tester", email: "me@star.com" }) }));
    expect(await screen.findByText("아이디와 이메일이 맞으면 인증코드를 보냈습니다. 메일함을 확인해주세요.")).toBeInTheDocument();
    // 보낸 뒤에는 아이디·이메일을 고정한다
    expect(screen.getByLabelText("아이디")).toHaveAttribute("readonly");

    const codeBox = screen.getByLabelText(/인증코드 · 남은 시간/);
    await userEvent.type(codeBox, "000000");
    await userEvent.click(screen.getByRole("button", { name: "확인" }));
    expect(await screen.findByText("인증코드가 올바르지 않습니다. (남은 횟수 4회)")).toBeInTheDocument();
    await userEvent.clear(codeBox);
    await userEvent.type(codeBox, "123456{Enter}");
    expect(await screen.findByRole("status", { name: "이메일 인증 완료" })).toBeInTheDocument();

    const submit = screen.getByRole("button", { name: "비밀번호 변경" });
    await userEvent.type(screen.getByLabelText("새 비밀번호"), "newpass456!");
    await userEvent.type(screen.getByLabelText("새 비밀번호 확인"), "newpass456?");
    expect(screen.getByLabelText("새 비밀번호 확인")).toHaveAttribute("aria-invalid", "true");
    expect(submit).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("새 비밀번호 확인"));
    await userEvent.type(screen.getByLabelText("새 비밀번호 확인"), "newpass456!");
    await userEvent.click(submit);
    expect(client.apiJson).toHaveBeenCalledWith("/auth/password/reset", expect.objectContaining({ body: JSON.stringify({ email: "me@star.com", token: "reset-token", newPassword: "newpass456!" }) }));
    expect(await screen.findByRole("status")).toHaveTextContent("비밀번호가 바뀌었습니다.");
    expect(screen.getByRole("link", { name: "로그인으로" })).toHaveAttribute("href", "/login");
  });
});
