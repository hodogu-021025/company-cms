import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AptitudeTest } from "../api/careers";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
const api = vi.hoisted(() => ({ fetchTest: vi.fn(), startTest: vi.fn(), submitTest: vi.fn() }));
vi.mock("../api/careers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/careers")>();
  return { ...actual, fetchTest: api.fetchTest, startTest: api.startTest, submitTest: api.submitTest };
});

import { AptitudeTestPage } from "./AptitudeTestPage";

const base: AptitudeTest = {
  state: "NOT_STARTED",
  postingTitle: "백엔드 개발자 (Spring Boot)",
  deadline: null,
  timeLimitMinutes: 30,
  requiredCount: 1,
  optionalCount: 1,
  questions: null,
  expiresAt: null,
  now: "2026-09-25T10:00:00",
  failReason: null,
};

const inProgress: AptitudeTest = {
  ...base,
  state: "IN_PROGRESS",
  questions: [
    { id: 11, question: "보안 문항", choices: ["공유한다", "보고한다"], required: true, points: 1 },
    { id: 12, question: "수열 문항", choices: ["40", "42"], required: false, points: 1 },
  ],
  // 서버 시각 기준 30분 남음
  expiresAt: "2026-09-25T10:30:00",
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

  it("안내를 보여주고, 시작하면 문항과 남은 시간이 나오며, 답을 골라 제출하면 결과를 보여준다", async () => {
    api.fetchTest.mockResolvedValue(base);
    api.startTest.mockResolvedValue(inProgress);
    api.submitTest.mockResolvedValue({ ...base, state: "PASSED" });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();

    const intro = await screen.findByRole("region", { name: "적성검사 안내" });
    expect(within(intro).getByText("이력서가 저장되었습니다. 적성검사를 통과해야 지원서가 최종 제출됩니다.")).toBeInTheDocument();
    expect(within(intro).getByText(/필수 문항은 모두 맞혀야 통과합니다/)).toBeInTheDocument();
    expect(within(intro).getByText(/제한 시간은 30분/)).toBeInTheDocument();
    expect(within(intro).getByText(/상시 채용 공고라 기한이 없습니다/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "검사 시작" }));
    expect(api.startTest).toHaveBeenCalledWith(5);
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
  });

  it("검사 시작은 확인창에서 취소하면 시작하지 않는다", async () => {
    api.fetchTest.mockResolvedValue(base);
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "검사 시작" }));
    expect(api.startTest).not.toHaveBeenCalled();
  });

  it("불합격이면 사유와 다음 채용 기간 안내를 보여준다", async () => {
    api.fetchTest.mockResolvedValue({ ...base, state: "FAILED", failReason: "WRONG_REQUIRED" });
    renderPage();
    expect(await screen.findByRole("heading", { name: "적성검사에 통과하지 못했습니다" })).toBeInTheDocument();
    expect(screen.getByText(/사유: 필수 문항 오답/)).toBeInTheDocument();
    expect(screen.getByText(/다음 채용 기간에 다시 지원해 주세요/)).toBeInTheDocument();
  });
});
