import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AptitudeTest } from "../api/careers";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
const api = vi.hoisted(() => ({ fetchTest: vi.fn(), submitTest: vi.fn() }));
vi.mock("../api/careers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/careers")>();
  return { ...actual, fetchTest: api.fetchTest, submitTest: api.submitTest };
});

import { AptitudeTestPage } from "./AptitudeTestPage";

// 검사는 이력서 제출과 함께 이미 시작돼 있어, 페이지를 열면 바로 문항이 나온다
const inProgress: AptitudeTest = {
  state: "IN_PROGRESS",
  postingTitle: "백엔드 개발자 (Spring Boot)",
  deadline: null,
  timeLimitMinutes: 30,
  requiredCount: 1,
  optionalCount: 1,
  questions: [
    { id: 11, question: "보안 문항", choices: ["공유한다", "보고한다"], required: true, points: 1 },
    { id: 12, question: "수열 문항", choices: ["40", "42"], required: false, points: 1 },
  ],
  // 서버 시각 기준 30분 남음
  expiresAt: "2026-09-25T10:30:00",
  now: "2026-09-25T10:00:00",
  failReason: null,
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/careers/applications/5/test"]}>
      <Routes>
        <Route path="/careers/applications/:id/test" element={<AptitudeTestPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("AptitudeTestPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });
  afterEach(() => vi.restoreAllMocks());

  // 다른 탭에서 이미 냈거나 요청이 겹쳐 "이미 제출" 이 오면, 오류 대신 결과를 다시 읽어 보여 준다
  it("이미 제출된 검사면 오류 대신 결과를 보여 준다", async () => {
    const { ApiError } = await import("../api/client");
    api.fetchTest.mockResolvedValueOnce(inProgress).mockResolvedValueOnce({ ...inProgress, state: "PASSED", questions: null, expiresAt: null });
    api.submitTest.mockRejectedValue(new ApiError("이미 제출한 적성검사입니다. 재응시는 할 수 없습니다.", 400));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();
    await screen.findByRole("list", { name: "적성검사 문항" });
    await userEvent.click(screen.getByRole("button", { name: "답안 제출" }));
    expect(await screen.findByText(/적성검사를 통과했습니다/)).toBeInTheDocument();
    expect(screen.queryByText(/이미 제출한 적성검사입니다/)).toBeNull();
    expect(api.submitTest).toHaveBeenCalledTimes(1);
  });

  it("검사를 못 읽으면 다시 시도할 수 있다", async () => {
    api.fetchTest.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(inProgress);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    expect(await screen.findByRole("list", { name: "적성검사 문항" })).toBeInTheDocument();
  });

  it("푸는 중에 지원현황으로 나가려 하면 한 번 묻는다", async () => {
    api.fetchTest.mockResolvedValue(inProgress);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderPage();
    await screen.findByRole("list", { name: "적성검사 문항" });
    await userEvent.click(screen.getByRole("link", { name: /지원현황/ }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("적성검사를 푸는 중입니다"));
    expect(screen.getByRole("list", { name: "적성검사 문항" })).toBeInTheDocument();
  });

  it("열면 바로 문항과 남은 시간이 나오고, 답을 골라 제출하면 결과를 보여준다", async () => {
    api.fetchTest.mockResolvedValue(inProgress);
    api.submitTest.mockResolvedValue({ ...inProgress, state: "PASSED", questions: null, expiresAt: null });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();

    const questions = await screen.findByRole("list", { name: "적성검사 문항" });
    expect(within(questions).getByText("필수")).toBeInTheDocument();
    expect(within(questions).getByText("가산점 +1")).toBeInTheDocument();
    expect(screen.getByRole("timer")).toHaveTextContent(/남은 시간 (30:00|29:5\d)/);

    await userEvent.click(screen.getByLabelText("보고한다"));
    await userEvent.click(screen.getByLabelText("42"));
    expect(screen.getByRole("timer")).toHaveTextContent("답한 문항 2 / 2");
    await userEvent.click(screen.getByRole("button", { name: "답안 제출" }));
    expect(api.submitTest).toHaveBeenCalledWith(5, { 11: 1, 12: 1 });
    expect(await screen.findByRole("heading", { name: "적성검사를 통과했습니다" })).toBeInTheDocument();
    expect(screen.getByText(/지원서가 최종 제출되었습니다/)).toBeInTheDocument();
  });

  it("불합격이면 사유와 다음 채용 기간 안내를 보여준다", async () => {
    api.fetchTest.mockResolvedValue({ ...inProgress, state: "FAILED", questions: null, expiresAt: null, failReason: "WRONG_REQUIRED" });
    renderPage();
    expect(await screen.findByRole("heading", { name: "적성검사에 통과하지 못했습니다" })).toBeInTheDocument();
    expect(screen.getByText(/사유: 필수 문항 오답/)).toBeInTheDocument();
    expect(screen.getByText(/다음 채용 기간에 다시 지원해 주세요/)).toBeInTheDocument();
  });
});
