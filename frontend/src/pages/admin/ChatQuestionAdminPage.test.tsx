import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));
const api = vi.hoisted(() => ({
  fetchUnansweredQuestions: vi.fn(),
  fetchAdminChatRules: vi.fn(),
  createChatRule: vi.fn(),
  updateChatRule: vi.fn(),
  deleteChatRule: vi.fn(),
  deleteUnansweredQuestion: vi.fn(),
}));
vi.mock("../../api/chat", () => api);

import { ChatQuestionAdminPage } from "./ChatQuestionAdminPage";

function page<T>(content: T[], pageNo = 0, totalPages = 1) {
  return { content, page: pageNo, size: 10, totalElements: content.length + pageNo * 10, totalPages };
}

const rule = { id: 3, keywords: ["환불"], answer: "환불 안내", linkLabel: null, linkTo: null, active: true, updatedAt: "2026-09-29T10:00:00" };

function renderPage() {
  return render(
    <MemoryRouter>
      <ChatQuestionAdminPage />
    </MemoryRouter>,
  );
}

describe("ChatQuestionAdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchUnansweredQuestions.mockResolvedValue(
      page([{ normalizedQuestion: "요금제 알려줘", sampleQuestion: "요금제 알려줘?", count: 3, lastAskedAt: "2026-09-29T10:00:00" }]),
    );
    api.fetchAdminChatRules.mockResolvedValue(page([rule]));
    api.createChatRule.mockResolvedValue(rule);
  });

  it("답변 만들기는 정리된 질문을 키워드로 채우고, 긴 키워드는 줄이라고 알린다", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "답변 만들기" }));
    const keywords = screen.getByLabelText(/키워드/);
    // 끝 물음표 없는 정리본
    expect(keywords).toHaveValue("요금제 알려줘");
    // 새 규칙 폼이 열려 있는 동안 "+ 규칙 추가" 는 숨긴다
    expect(screen.queryByRole("button", { name: "+ 규칙 추가" })).toBeNull();

    await userEvent.clear(keywords);
    await userEvent.type(keywords, "요금제별로 가격이 어떻게 되는지 궁금합니다");
    expect(screen.getByRole("note")).toHaveTextContent("핵심 낱말");
  });

  it("사이트 밖 주소 링크는 저장하지 않고, 저장 안 한 내용이 있으면 다른 줄을 열기 전에 묻는다", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "+ 규칙 추가" }));
    await userEvent.type(screen.getByLabelText(/키워드/), "배송");
    await userEvent.type(screen.getByLabelText("답변"), "배송 안내");
    await userEvent.type(screen.getByLabelText(/링크 이름/), "밖");
    await userEvent.type(screen.getByLabelText(/링크 주소/), "https://evil.example");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(await screen.findByText(/사이트 안 경로로 입력하세요/)).toBeInTheDocument();
    expect(api.createChatRule).not.toHaveBeenCalled();

    // 다른 규칙의 "수정" 을 누르면 버릴지 묻고, 아니오면 지금 폼을 그대로 둔다
    await userEvent.click(screen.getByRole("button", { name: "수정" }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("저장하지 않은 내용"));
    expect(screen.getByLabelText(/키워드/)).toHaveValue("배송");
  });

  it("한 글자 키워드는 저장하지 않고 알려 준다", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "+ 규칙 추가" }));
    await userEvent.type(screen.getByLabelText(/키워드/), "요, 배송");
    await userEvent.type(screen.getByLabelText("답변"), "배송 안내");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(await screen.findByText(/키워드는 2자 이상이어야 합니다 \(요\)/)).toBeInTheDocument();
    expect(api.createChatRule).not.toHaveBeenCalled();
  });

  it("목록이 10개를 넘으면 페이지로 나눠 읽는다", async () => {
    api.fetchAdminChatRules.mockImplementation((pageNo: number) => Promise.resolve(page([{ ...rule, id: 100 + pageNo }], pageNo, 2)));
    renderPage();
    const rules = await screen.findAllByRole("navigation");
    await userEvent.click(within(rules[rules.length - 1]).getByRole("button", { name: "2" }));
    await waitFor(() => expect(api.fetchAdminChatRules).toHaveBeenLastCalledWith(1));
  });
});
