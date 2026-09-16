import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ login: vi.fn() }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: null, loading: false, login: auth.login }) }));
vi.mock("../theme/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme: () => {} }) }));
vi.mock("../components/Header", () => ({ Header: () => null }));

const client = vi.hoisted(() => ({ apiJson: vi.fn() }));
vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return { ...actual, apiJson: client.apiJson };
});

import { SignupPage } from "./SignupPage";

async function fillForm(password: string, confirm: string, phone = "01012345678") {
  await userEvent.type(screen.getByLabelText("아이디"), "newuser");
  await userEvent.type(screen.getByLabelText("비밀번호"), password);
  await userEvent.type(screen.getByLabelText("비밀번호 확인"), confirm);
  await userEvent.type(screen.getByLabelText("이름"), "홍길동");
  await userEvent.type(screen.getByLabelText("전화번호"), phone);
  await userEvent.type(screen.getByLabelText("이메일"), "new@star.com");
}

const PHONE_ERROR = "전화번호는 010으로 시작하는 숫자 11자리로 입력해주세요. (예: 01012345678)";

describe("SignupPage 비밀번호 확인", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    client.apiJson.mockResolvedValue({ userId: 1 });
    auth.login.mockResolvedValue(undefined);
    render(
      <MemoryRouter>
        <SignupPage />
      </MemoryRouter>,
    );
  });

  it("비밀번호 아래에 확인 칸이 있다", () => {
    const password = screen.getByLabelText("비밀번호");
    const confirm = screen.getByLabelText("비밀번호 확인");
    expect(confirm).toHaveAttribute("type", "password");
    expect(confirm).toBeRequired();
    // 비밀번호 칸 뒤, 이름 칸 앞에 있다
    expect(password.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(confirm.compareDocumentPosition(screen.getByLabelText("이름")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("확인 칸이 다르면 바로 알려 주고 가입 요청을 보내지 않는다", async () => {
    await fillForm("password123", "password124");
    const confirm = screen.getByLabelText("비밀번호 확인");
    expect(confirm).toHaveAttribute("aria-invalid", "true");
    expect(confirm).toHaveAccessibleDescription("비밀번호가 일치하지 않습니다.");

    await userEvent.click(screen.getByRole("button", { name: "회원가입" }));
    expect(client.apiJson).not.toHaveBeenCalled();
    expect(screen.getAllByText("비밀번호가 일치하지 않습니다.")).toHaveLength(2);
  });

  it("확인 칸이 같으면 가입하고 로그인한다", async () => {
    await fillForm("password123", "password123");
    expect(screen.getByLabelText("비밀번호 확인")).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByText("비밀번호가 일치하지 않습니다.")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "회원가입" }));
    expect(client.apiJson).toHaveBeenCalledTimes(1);
    const body = JSON.parse(client.apiJson.mock.calls[0][1].body as string);
    expect(body).toEqual({ username: "newuser", password: "password123", fullName: "홍길동", phoneNumber: "01012345678", email: "new@star.com" });
    expect(auth.login).toHaveBeenCalledWith("newuser", "password123");
  });
});

describe("SignupPage 전화번호 형식", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    client.apiJson.mockResolvedValue({ userId: 1 });
    auth.login.mockResolvedValue(undefined);
    render(
      <MemoryRouter>
        <SignupPage />
      </MemoryRouter>,
    );
  });

  it("숫자만 11자리까지 들어가고, 하이픈을 넣어도 숫자만 남는다", async () => {
    const phone = screen.getByLabelText("전화번호");
    expect(phone).toHaveAttribute("placeholder", "01012345678");
    await userEvent.type(phone, "010-1234-5678-9");
    expect(phone).toHaveValue("01012345678");
    expect(phone).toHaveAccessibleDescription("하이픈(-) 없이 숫자만 입력해주세요.");
  });

  it("010으로 시작하지 않거나 짧으면 칸을 벗어날 때 알려 주고, 가입 요청을 보내지 않는다", async () => {
    await fillForm("password123", "password123", "0212345678");
    const phone = screen.getByLabelText("전화번호");
    expect(phone).toHaveAttribute("aria-invalid", "true");
    expect(phone).toHaveAccessibleDescription(PHONE_ERROR);

    await userEvent.click(screen.getByRole("button", { name: "회원가입" }));
    expect(client.apiJson).not.toHaveBeenCalled();
    expect(screen.getAllByText(PHONE_ERROR)).toHaveLength(2);

    // 고치면 오류가 사라지고 가입된다
    await userEvent.clear(phone);
    await userEvent.type(phone, "01098765432");
    expect(phone).toHaveAttribute("aria-invalid", "false");
    await userEvent.click(screen.getByRole("button", { name: "회원가입" }));
    expect(client.apiJson).toHaveBeenCalledTimes(1);
  });

  it("입력하는 도중에는 오류를 보여 주지 않는다", async () => {
    const phone = screen.getByLabelText("전화번호");
    await userEvent.type(phone, "010");
    expect(phone).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByText(PHONE_ERROR)).toBeNull();
  });
});
