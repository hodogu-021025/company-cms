import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: null as null | { userId: number }, login: vi.fn() }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false, login: auth.login }) }));
vi.mock("../theme/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme: () => {} }) }));
vi.mock("../components/Header", () => ({ Header: () => null }));

const client = vi.hoisted(() => ({ apiJson: vi.fn() }));
vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return { ...actual, apiJson: client.apiJson };
});

import { ApiError } from "../api/client";
import { SignupPage } from "./SignupPage";

// apiJson 가짜: 경로별로 답한다 (발송 → 안내문, 확인 → 토큰, 가입 → userId)
function mockApi() {
  client.apiJson.mockImplementation((path: string, options?: RequestInit) => {
    if (path === "/auth/email/send-code") return Promise.resolve({ message: "인증코드를 보냈습니다.\n메일함을 확인해주세요." });
    if (path === "/auth/email/verify") {
      const body = JSON.parse(options?.body as string);
      return body.code === "123456" ? Promise.resolve({ token: "verified-token" }) : Promise.reject(new ApiError("인증코드가 올바르지 않습니다. (남은 횟수 4회)", 400));
    }
    return Promise.resolve({ userId: 1 });
  });
}

// 이메일을 적고 인증코드를 받아 맞힌다
async function verifyEmail(email = "new@star.com", code = "123456") {
  await userEvent.type(screen.getByLabelText("이메일"), email);
  await userEvent.click(screen.getByRole("button", { name: "인증코드 발송" }));
  await userEvent.type(await screen.findByLabelText(/인증코드/), code);
  await userEvent.click(screen.getByRole("button", { name: "확인" }));
}

async function fillForm(password: string, confirm: string, phone = "01012345678") {
  await userEvent.type(screen.getByLabelText("아이디"), "newuser");
  await userEvent.type(screen.getByLabelText("비밀번호"), password);
  await userEvent.type(screen.getByLabelText("비밀번호 확인"), confirm);
  await userEvent.type(screen.getByLabelText("이름"), "홍길동");
  await userEvent.type(screen.getByLabelText("전화번호"), phone);
  await verifyEmail();
  await screen.findByRole("status", { name: "이메일 인증 완료" });
}

// 가입 요청만 골라낸다 (인증 발송·확인 호출은 앞에 섞여 있다)
function signupCalls() {
  return client.apiJson.mock.calls.filter(([path]) => path === "/auth/signup");
}

const PHONE_ERROR = "전화번호는 010으로 시작하는 숫자 11자리로 입력해주세요. (예: 01012345678)";

describe("SignupPage 비밀번호 확인", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi();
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
    expect(signupCalls()).toHaveLength(0);
    expect(screen.getAllByText("비밀번호가 일치하지 않습니다.")).toHaveLength(2);
  });

  it("확인 칸이 같으면 가입하고 로그인한다", async () => {
    await fillForm("password123", "password123");
    expect(screen.getByLabelText("비밀번호 확인")).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByText("비밀번호가 일치하지 않습니다.")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "회원가입" }));
    expect(signupCalls()).toHaveLength(1);
    const body = JSON.parse(signupCalls()[0][1].body as string);
    expect(body).toEqual({ username: "newuser", password: "password123", fullName: "홍길동", phoneNumber: "01012345678", email: "new@star.com", emailVerificationToken: "verified-token" });
    expect(auth.login).toHaveBeenCalledWith("newuser", "password123");
  });
});

describe("SignupPage 전화번호 형식", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi();
    auth.login.mockResolvedValue(undefined);
    render(
      <MemoryRouter>
        <SignupPage />
      </MemoryRouter>,
    );
  });

  it("아이디 규칙을 안내하고, 숫자로만 된 아이디는 가입 요청을 보내지 않는다", async () => {
    expect(screen.getByLabelText("아이디")).toHaveAccessibleDescription("영문으로 시작하는 4~30자 (영문·숫자·밑줄)");
    await fillForm("password123", "password123");
    await userEvent.clear(screen.getByLabelText("아이디"));
    await userEvent.type(screen.getByLabelText("아이디"), "1020");
    await userEvent.click(screen.getByRole("button", { name: "회원가입" }));
    expect(signupCalls()).toHaveLength(0);
    expect(screen.getByText("아이디는 영문으로 시작하는 4~30자의 영문·숫자·밑줄(_)로 입력해주세요.")).toBeInTheDocument();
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
    expect(signupCalls()).toHaveLength(0);
    expect(screen.getAllByText(PHONE_ERROR)).toHaveLength(2);

    // 고치면 오류가 사라지고 가입된다
    await userEvent.clear(phone);
    await userEvent.type(phone, "01098765432");
    expect(phone).toHaveAttribute("aria-invalid", "false");
    await userEvent.click(screen.getByRole("button", { name: "회원가입" }));
    expect(signupCalls()).toHaveLength(1);
  });

  it("입력하는 도중에는 오류를 보여 주지 않는다", async () => {
    const phone = screen.getByLabelText("전화번호");
    await userEvent.type(phone, "010");
    expect(phone).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByText(PHONE_ERROR)).toBeNull();
  });
});

describe("SignupPage 이메일 인증", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi();
    auth.login.mockResolvedValue(undefined);
    render(
      <MemoryRouter>
        <SignupPage />
      </MemoryRouter>,
    );
  });

  it("이메일 형식이 될 때까지 발송 버튼이 잠겨 있고, 보내면 코드 칸과 남은 시간이 나온다", async () => {
    const send = screen.getByRole("button", { name: "인증코드 발송" });
    expect(send).toBeDisabled();
    await userEvent.type(screen.getByLabelText("이메일"), "new@star");
    expect(send).toBeDisabled();
    await userEvent.type(screen.getByLabelText("이메일"), ".com");
    expect(send).toBeEnabled();
    expect(screen.queryByLabelText(/인증코드/)).toBeNull();

    await userEvent.click(send);
    expect(client.apiJson).toHaveBeenCalledWith("/auth/email/send-code", expect.objectContaining({ method: "POST", body: JSON.stringify({ email: "new@star.com" }) }));
    expect(await screen.findByText("인증코드를 보냈습니다. 메일함을 확인해주세요.")).toBeInTheDocument();
    expect(screen.getByLabelText(/인증코드 · 남은 시간 (9:5|10:00)/)).toBeInTheDocument();
    // 60초 동안은 재발송이 잠긴다
    expect(screen.getByRole("button", { name: /재발송 \d+초/ })).toBeDisabled();
  });

  it("틀린 코드는 서버 안내를 보여주고, 맞히면 인증 완료 표시로 바뀌며 가입 요청에 토큰이 실린다", async () => {
    await userEvent.type(screen.getByLabelText("이메일"), "new@star.com");
    await userEvent.click(screen.getByRole("button", { name: "인증코드 발송" }));
    const codeBox = await screen.findByLabelText(/인증코드/);
    // 숫자만 6자리
    await userEvent.type(codeBox, "12a3-45");
    expect(codeBox).toHaveValue("12345");
    expect(screen.getByRole("button", { name: "확인" })).toBeDisabled();
    await userEvent.type(codeBox, "0");
    await userEvent.click(screen.getByRole("button", { name: "확인" }));
    expect(await screen.findByText("인증코드가 올바르지 않습니다. (남은 횟수 4회)")).toBeInTheDocument();

    await userEvent.clear(codeBox);
    await userEvent.type(codeBox, "123456{Enter}");
    expect(await screen.findByRole("status", { name: "이메일 인증 완료" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/인증코드/)).toBeNull();
    expect(screen.queryByText("인증코드가 올바르지 않습니다. (남은 횟수 4회)")).toBeNull();
  });

  it("인증 없이 가입을 누르면 안내하고 보내지 않는다", async () => {
    await userEvent.type(screen.getByLabelText("아이디"), "newuser");
    await userEvent.type(screen.getByLabelText("비밀번호"), "password123");
    await userEvent.type(screen.getByLabelText("비밀번호 확인"), "password123");
    await userEvent.type(screen.getByLabelText("이름"), "홍길동");
    await userEvent.type(screen.getByLabelText("전화번호"), "01012345678");
    await userEvent.type(screen.getByLabelText("이메일"), "new@star.com");
    await userEvent.click(screen.getByRole("button", { name: "회원가입" }));
    expect(signupCalls()).toHaveLength(0);
    expect(screen.getByText("이메일 인증을 완료해주세요.")).toBeInTheDocument();
  });

  it("인증한 뒤 이메일을 고치면 인증이 풀리고 다시 받아야 한다", async () => {
    await verifyEmail();
    await screen.findByRole("status", { name: "이메일 인증 완료" });
    await userEvent.type(screen.getByLabelText("이메일"), "x");
    expect(screen.queryByRole("status", { name: "이메일 인증 완료" })).toBeNull();
    expect(screen.getByRole("button", { name: "인증코드 발송" })).toBeEnabled();
  });
});

describe("SignupPage 로그인 상태", () => {
  it("이미 로그인한 상태로 들어오면 가입 폼 없이 홈으로 보낸다", () => {
    auth.user = { userId: 1 };
    try {
      render(
        <MemoryRouter initialEntries={["/signup"]}>
          <Routes>
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/" element={<p>홈 화면</p>} />
          </Routes>
        </MemoryRouter>,
      );
      expect(screen.queryByRole("heading", { name: "회원가입" })).not.toBeInTheDocument();
      expect(screen.getByText("홈 화면")).toBeInTheDocument();
    } finally {
      auth.user = null;
    }
  });
});
