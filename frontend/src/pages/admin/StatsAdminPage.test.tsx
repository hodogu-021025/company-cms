import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));
const api = vi.hoisted(() => ({ fetchDashboardStats: vi.fn() }));
vi.mock("../../api/stats", () => api);

import { ApiError } from "../../api/client";
import { StatsAdminPage } from "./StatsAdminPage";

function days(values: number[]) {
  return values.map((count, i) => ({ date: `2026-09-${String(8 + i).padStart(2, "0")}`, count }));
}

const stats = {
  from: "2026-09-08",
  to: "2026-10-07",
  dailyVisitors: days([...Array(29).fill(0), 12]),
  dailyInquiries: days([...Array(28).fill(0), 2, 1]),
  dailySignups: days([...Array(29).fill(0), 3]),
  dailyRevenue: days([...Array(29).fill(0), 29_900]),
  summary: { todayVisitors: 12, visitors: 40, pageViews: 95, inquiries: 3, signups: 3, revenue: 29_900, totalUsers: 18, subscriptions: { PRO: 1, LITE: 2 } },
  topPages: [
    { path: "/", count: 50 },
    { path: "/pricing", count: 20 },
    { path: "/unknown-page", count: 5 },
  ],
};

function renderPage() {
  return render(
    <MemoryRouter>
      <StatsAdminPage />
    </MemoryRouter>,
  );
}

describe("StatsAdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchDashboardStats.mockResolvedValue(stats);
  });

  it("요약 숫자, 네 가지 30일 추이, 많이 본 화면을 보여 준다", async () => {
    renderPage();
    const summary = await screen.findByLabelText("요약");
    expect(within(summary).getByText("12명")).toBeInTheDocument();
    expect(within(summary).getByText("페이지 열람 95회 · 중복 제외")).toBeInTheDocument();
    expect(within(summary).getByText("29,900원")).toBeInTheDocument();
    expect(within(summary).getByText("Pro 1 · Lite 2")).toBeInTheDocument();
    expect(screen.getByText(/2026.09.08 ~ 2026.10.07/)).toBeInTheDocument();

    for (const title of ["방문자", "문의 접수", "가입", "순매출"]) {
      expect(screen.getByRole("region", { name: `${title} 추이` })).toBeInTheDocument();
    }
    expect(screen.getByRole("img", { name: "최근 30일 문의 접수: 합계 3건, 하루 최대 2건" })).toBeInTheDocument();

    const pages = screen.getByRole("region", { name: "많이 본 화면" });
    expect(within(pages).getByText("홈")).toBeInTheDocument();
    expect(within(pages).getByText("요금제")).toBeInTheDocument();
    // 이름을 모르는 화면은 경로 그대로
    expect(within(pages).getByText("/unknown-page")).toBeInTheDocument();
  });

  it("불러오지 못하면 다시 시도할 수 있다", async () => {
    api.fetchDashboardStats.mockRejectedValueOnce(new ApiError("관리자 전용 기능입니다.", 403));
    renderPage();
    expect(await screen.findByText("관리자 전용 기능입니다.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByLabelText("요약")).toBeInTheDocument();
  });
});
