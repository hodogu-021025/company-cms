import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./LogoLoader", () => ({ LogoLoader: () => null }));
const auth = vi.hoisted(() => ({ user: null as null | Record<string, unknown> }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));
const chatApi = vi.hoisted(() => ({ fetchChatRules: vi.fn(), reportUnansweredQuestion: vi.fn() }));
vi.mock("../api/chat", () => chatApi);

import { AiChatWidget } from "./AiChatWidget";

const member = {
  userId: 7,
  username: "hong",
  fullName: "홍길동",
  email: "hong@example.com",
  phoneNumber: null,
  roles: ["ROLE_MEMBER"],
  plan: "PRO",
  billingCycle: "YEARLY",
  subscribed: true,
};

function renderWidget() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <AiChatWidget />
    </MemoryRouter>,
  );
}

async function ask(text: string) {
  const dialog = screen.getByRole("dialog", { name: "STAR ChatBot 채팅" });
  await userEvent.type(within(dialog).getByLabelText("질문 입력"), text);
  await userEvent.click(within(dialog).getByRole("button", { name: "보내기" }));
  // 답이 오면 입력이 다시 열린다 (생각하는 시간이 있다)
  await waitFor(() => expect(within(dialog).queryByLabelText("답변 작성 중")).toBeNull(), { timeout: 4000 });
}

describe("AiChatWidget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = null;
    chatApi.fetchChatRules.mockResolvedValue([]);
    chatApi.reportUnansweredQuestion.mockResolvedValue(undefined);
  });

  it("답하지 못한 질문은 서버에 남기되, 같은 질문을 거듭 물어도 한 번만 남긴다", async () => {
    renderWidget();
    await userEvent.click(screen.getByRole("button", { name: "STAR ChatBot에게 물어보기" }));
    await screen.findByText(/STAR ChatBot입니다/);

    await ask("양자역학 설명해줘");
    await ask("양자역학 설명해줘?");
    expect(screen.getAllByText(/아직 답을 준비하지 못했어요/)).toHaveLength(2);
    expect(chatApi.reportUnansweredQuestion).toHaveBeenCalledTimes(1);
  }, 15000);

  it("관리자 규칙을 못 받으면 다음에 열 때 다시 받는다", async () => {
    chatApi.fetchChatRules.mockRejectedValueOnce(new Error("network"));
    renderWidget();
    const toggle = screen.getByRole("button", { name: "STAR ChatBot에게 물어보기" });
    await userEvent.click(toggle);
    await screen.findByText(/STAR ChatBot입니다/);
    await waitFor(() => expect(chatApi.fetchChatRules).toHaveBeenCalledTimes(1));

    // 닫았다가 다시 열면 한 번 더 받는다. 받은 뒤에는 오래되기 전까지 다시 받지 않는다
    await userEvent.click(screen.getByRole("button", { name: "STAR ChatBot 채팅 닫기" }));
    await userEvent.click(screen.getByRole("button", { name: "STAR ChatBot에게 물어보기" }));
    await waitFor(() => expect(chatApi.fetchChatRules).toHaveBeenCalledTimes(2));
    await userEvent.click(screen.getByRole("button", { name: "STAR ChatBot 채팅 닫기" }));
    await userEvent.click(screen.getByRole("button", { name: "STAR ChatBot에게 물어보기" }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(chatApi.fetchChatRules).toHaveBeenCalledTimes(2);
  });

  it("로그인한 사람이 바뀌면(로그아웃) 앞 사람의 대화를 지우고 인사말부터 다시 시작한다", async () => {
    auth.user = member;
    const view = renderWidget();
    await userEvent.click(screen.getByRole("button", { name: "STAR ChatBot에게 물어보기" }));
    await screen.findByText(/STAR ChatBot입니다/);
    await ask("안녕");
    expect(screen.getByText(/안녕하세요, 홍길동님/)).toBeInTheDocument();

    auth.user = null;
    await act(async () => {
      view.rerender(
        <MemoryRouter initialEntries={["/"]}>
          <AiChatWidget />
        </MemoryRouter>,
      );
    });
    expect(screen.queryByText(/홍길동/)).toBeNull();
    expect(screen.getByText(/STAR ChatBot입니다/)).toBeInTheDocument();
  }, 15000);

  it("닫으면 포커스가 여닫는 버튼으로 돌아온다", async () => {
    renderWidget();
    await userEvent.click(screen.getByRole("button", { name: "STAR ChatBot에게 물어보기" }));
    await screen.findByText(/STAR ChatBot입니다/);
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "STAR ChatBot에게 물어보기" })).toHaveFocus();
  });
});
