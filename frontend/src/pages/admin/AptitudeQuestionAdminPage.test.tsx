import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AptitudeQuestion } from "../../api/careers";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => <div role="status" aria-label="불러오는 중" /> }));
const api = vi.hoisted(() => ({ fetchCareerScope: vi.fn(), fetchQuestions: vi.fn(), createQuestion: vi.fn(), updateQuestion: vi.fn(), deleteQuestion: vi.fn() }));
vi.mock("../../api/careers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/careers")>();
  return { ...actual, ...api };
});

// 공고는 서버(API)에서 읽는다. 테스트는 옮기기 전 공고 7개로 흉내 낸다
vi.mock("../../api/careerPostings", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/careerPostings")>();
  const { fixturePostingsApi } = await import("../../test/careerPostingsFixture");
  return { ...actual, ...fixturePostingsApi };
});

import { AptitudeQuestionAdminPage } from "./AptitudeQuestionAdminPage";

// 폼 입력이 많아 전체 테스트를 한꺼번에 돌릴 때 기본 5초를 넘길 수 있다
vi.setConfig({ testTimeout: 20000 });

const devQuestion: AptitudeQuestion = {
  id: 5,
  postingGroup: "develop",
  postingId: null,
  postingTitle: null,
  required: true,
  question: "SQL 에서 중복을 없애는 키워드는?",
  choices: ["DISTINCT", "UNIQUE", "GROUP"],
  answerIndex: 0,
  points: 0,
  active: true,
  sortOrder: 3,
  updatedAt: "2026-09-28T10:00:00",
  served: false,
};

function renderPage() {
  return render(
    <MemoryRouter>
      <AptitudeQuestionAdminPage />
    </MemoryRouter>,
  );
}

describe("AptitudeQuestionAdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchQuestions.mockResolvedValue({ content: [devQuestion], page: 0, size: 10, totalElements: 1, totalPages: 1 });
    api.createQuestion.mockImplementation((input) => Promise.resolve({ ...devQuestion, id: 9, ...input }));
    api.deleteQuestion.mockResolvedValue(undefined);
  });

  it("팀장은 자기 직군의 문항만 보고, 새 문항은 자기 직군으로만 추가한다", async () => {
    api.fetchCareerScope.mockResolvedValue({ all: false, groups: ["develop"] });
    renderPage();
    expect(api.fetchQuestions).toHaveBeenCalledWith(null, null, 0);
    const table = await screen.findByRole("table");
    expect(within(table).getByText("SQL 에서 중복을 없애는 키워드는?")).toBeInTheDocument();
    expect(within(table).getByText("필수")).toBeInTheDocument();
    expect(within(table).getByText("DISTINCT")).toBeInTheDocument();
    expect(await screen.findByText(/우리 팀 직군의 문항만 다룰 수 있습니다/)).toBeInTheDocument();

    // 필터에는 전체와 Develop 만 (공통은 관리자만)
    await userEvent.click(screen.getByRole("combobox", { name: "직군별 보기" }));
    expect(screen.getByRole("option", { name: "Develop" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "공통" })).toBeNull();
    await userEvent.click(screen.getByRole("option", { name: "Develop" }));
    await waitFor(() => expect(api.fetchQuestions).toHaveBeenLastCalledWith("develop", null, 0));
    // 직군을 고르면 왼쪽 세부 드롭다운이 열리고, 직군 공통과 그 직군의 공고들이 나온다
    const detail = screen.getByRole("combobox", { name: "세부 보기" });
    expect(detail).toBeEnabled();
    await userEvent.click(detail);
    expect(screen.getByRole("option", { name: "직군 공통" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "백엔드 개발자 (Spring Boot)" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "서비스 운영 매니저" })).toBeNull();
    await userEvent.click(screen.getByRole("option", { name: "백엔드 개발자 (Spring Boot)" }));
    await waitFor(() => expect(api.fetchQuestions).toHaveBeenLastCalledWith("develop", "backend-engineer", 0));

    // 가산점 문항을 추가한다: 보기는 줄마다 하나, 정답은 그중 하나
    // 문항 추가를 누르면 폼이 열리고, 다시 누르면 닫힌다
    await userEvent.click(screen.getByRole("button", { name: "문항 추가" }));
    expect(screen.getByRole("form", { name: "문항 추가" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "문항 추가" }));
    await waitFor(() => expect(screen.queryByRole("form", { name: "문항 추가" })).toBeNull());
    await userEvent.click(screen.getByRole("button", { name: "문항 추가" }));
    const form = screen.getByRole("form", { name: "문항 추가" });
    expect(within(form).getByRole("combobox", { name: "문항 직군" })).toHaveTextContent("Develop");
    // 세부 필터에서 고른 공고가 폼에도 미리 들어간다
    expect(within(form).getByRole("combobox", { name: "문항 세부" })).toHaveTextContent("백엔드 개발자 (Spring Boot)");
    await userEvent.click(within(form).getByLabelText("가산점", { selector: "input[type=radio]" }));
    await userEvent.clear(within(form).getByLabelText("가산점", { selector: "input[type=number]" }));
    await userEvent.type(within(form).getByLabelText("가산점", { selector: "input[type=number]" }), "2");
    await userEvent.type(within(form).getByLabelText("문항"), "HTTP 상태 200의 뜻은?");
    // 보기는 기본 두 줄, + 로 한 줄 더. 정답은 줄 앞 동그라미
    await userEvent.type(within(form).getByLabelText("보기 1"), "성공");
    await userEvent.type(within(form).getByLabelText("보기 2"), "없음");
    expect(within(form).queryByLabelText("보기 3")).toBeNull();
    await userEvent.click(within(form).getByRole("button", { name: "보기 추가" }));
    await userEvent.type(within(form).getByLabelText("보기 3"), "오류");
    await userEvent.click(within(form).getByRole("radio", { name: "보기 1 정답" }));
    await userEvent.click(within(form).getByRole("button", { name: "추가" }));
    await waitFor(() =>
      expect(api.createQuestion).toHaveBeenCalledWith({
        postingGroup: "develop",
        postingId: "backend-engineer",
        required: false,
        question: "HTTP 상태 200의 뜻은?",
        choices: ["성공", "없음", "오류"],
        answerIndex: 0,
        points: 2,
        active: true,
        sortOrder: 0,
      }),
    );
    // 저장되면 폼이 닫히고 목록을 다시 읽는다
    await waitFor(() => expect(screen.queryByRole("form", { name: "문항 추가" })).toBeNull());
    expect(api.fetchQuestions.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  // 수정 폼을 연 채 다른 문항의 수정을 누르면 그 문항 내용으로 새로 열린다 (앞 문항 내용으로 다른 문항을 덮어쓰지 않게)
  it("다른 문항의 수정을 누르면 그 문항 내용으로 폼이 바뀌고, 그 문항에 저장한다", async () => {
    api.fetchCareerScope.mockResolvedValue({ all: false, groups: ["develop"] });
    const bonus: AptitudeQuestion = { ...devQuestion, id: 6, required: false, points: 0, question: "가산 문항", choices: ["가", "나"], answerIndex: 1 };
    api.fetchQuestions.mockResolvedValue({ content: [devQuestion, bonus], page: 0, size: 10, totalElements: 2, totalPages: 1 });
    api.updateQuestion.mockImplementation((id, input) => Promise.resolve({ ...bonus, id, ...input }));
    renderPage();
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: "문항 5 수정" }));
    expect(within(screen.getByRole("form", { name: "문항 수정" })).getByLabelText("문항")).toHaveValue("SQL 에서 중복을 없애는 키워드는?");
    await userEvent.click(screen.getByRole("button", { name: "문항 6 수정" }));
    const form = screen.getByRole("form", { name: "문항 수정" });
    expect(within(form).getByLabelText("문항")).toHaveValue("가산 문항");
    // 0점 가산 문항은 0점 그대로 불러온다 (1점으로 바꿔 불러오면 출제된 문항은 저장이 거절됐다)
    expect(within(form).getByLabelText("가산점", { selector: "input[type=number]" })).toHaveValue(0);
    // 빈칸으로 두면 서버가 1점으로 정하도록 null 로 보낸다
    await userEvent.clear(within(form).getByLabelText("가산점", { selector: "input[type=number]" }));
    await userEvent.click(within(form).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(api.updateQuestion).toHaveBeenCalledWith(6, expect.objectContaining({ question: "가산 문항", points: null })));
  });

  it("목록을 못 읽으면 다시 시도할 수 있다", async () => {
    api.fetchCareerScope.mockResolvedValue({ all: true, groups: ["business", "develop", "operate"] });
    api.fetchQuestions.mockRejectedValueOnce(new Error("network"));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("관리자는 공통 문항도 고를 수 있고, 삭제는 확인 뒤에 한다", async () => {
    api.fetchCareerScope.mockResolvedValue({ all: true, groups: ["business", "develop", "operate"] });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();
    await screen.findByRole("table");
    expect(screen.queryByText(/우리 팀 직군의 문항만/)).toBeNull();
    // 직군을 고르기 전에는 세부 드롭다운이 잠겨 있다
    expect(screen.getByRole("combobox", { name: "세부 보기" })).toBeDisabled();
    await userEvent.click(screen.getByRole("combobox", { name: "직군별 보기" }));
    expect(screen.getByRole("option", { name: "공통" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    // 지운 뒤 다시 읽으면 빈 페이지가 온다
    api.fetchQuestions.mockResolvedValue({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
    await userEvent.click(screen.getByRole("button", { name: "문항 5 삭제" }));
    expect(window.confirm).toHaveBeenCalled();
    await waitFor(() => expect(api.deleteQuestion).toHaveBeenCalledWith(5));
    await waitFor(() => expect(screen.queryByText("SQL 에서 중복을 없애는 키워드는?")).toBeNull());
  });

  it("출제된 문항은 지울 수 없고, 수정 폼에서 문항·보기·정답이 잠긴다", async () => {
    api.fetchCareerScope.mockResolvedValue({ all: false, groups: ["develop"] });
    api.fetchQuestions.mockResolvedValue({ content: [{ ...devQuestion, served: true }], page: 0, size: 10, totalElements: 1, totalPages: 1 });
    renderPage();
    const table = await screen.findByRole("table");
    expect(within(table).getByText(/보기 3개 · 출제됨/)).toBeInTheDocument();
    expect(within(table).getByRole("button", { name: "문항 5 삭제" })).toBeDisabled();

    await userEvent.click(within(table).getByRole("button", { name: "문항 5 수정" }));
    const form = screen.getByRole("form", { name: "문항 수정" });
    expect(within(form).getByText(/이미 출제된 문항이라/)).toBeInTheDocument();
    expect(within(form).getByLabelText("문항")).toHaveAttribute("readonly");
    expect(within(form).getByLabelText("보기 1")).toHaveAttribute("readonly");
    expect(within(form).getByLabelText("보기 2 정답")).toBeDisabled();
    expect(within(form).queryByRole("button", { name: "보기 추가" })).toBeNull();
  });
});
