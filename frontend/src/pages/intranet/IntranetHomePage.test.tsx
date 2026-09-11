import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toDateKey } from "../../api/schedules";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] }, loading: false }) }));

const api = vi.hoisted(() => ({
  fetchNotices: vi.fn(),
  fetchBoardPosts: vi.fn(),
  fetchSchedules: vi.fn(),
}));
vi.mock("../../api/notices", () => ({ fetchNotices: api.fetchNotices, fetchBoardPosts: api.fetchBoardPosts }));
vi.mock("../../api/schedules", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/schedules")>();
  return { ...actual, fetchSchedules: api.fetchSchedules };
});

import { IntranetHomePage } from "./IntranetHomePage";

function renderPage() {
  return render(
    <MemoryRouter>
      <IntranetHomePage />
    </MemoryRouter>,
  );
}

describe("IntranetHomePage 일정 칸", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchNotices.mockResolvedValue([]);
    api.fetchBoardPosts.mockResolvedValue([]);
  });

  it("오늘 일정이 있으면 이번 주 띠 아래에 시간·제목·종류·내용을 풀어서 보여준다", async () => {
    const today = toDateKey(new Date());
    api.fetchSchedules.mockResolvedValue([
      { id: 1, date: today, startHour: 10, endHour: 12, type: "TEAM", title: "주간 회의", description: "3층 회의실", ownerId: 1, ownerName: "김직원", editable: true },
      { id: 2, date: today, startHour: 15, endHour: 16, type: "PERSONAL", title: "치과", description: null, ownerId: 1, ownerName: "김직원", editable: true },
    ]);
    renderPage();
    expect(await screen.findByText("오늘 일정 2건")).toBeInTheDocument();
    expect(screen.getByText("10:00~12:00")).toBeInTheDocument();
    expect(screen.getByText("3층 회의실")).toBeInTheDocument();
    expect(screen.getByText("팀일정")).toBeInTheDocument();
    expect(screen.getByText("개인일정")).toBeInTheDocument();
  });

  it("이번 주 일정은 있지만 오늘 것이 없으면 그렇다고 알려준다", async () => {
    const other = new Date();
    other.setDate(other.getDate() + (other.getDay() === 0 ? -1 : 1));
    api.fetchSchedules.mockResolvedValue([
      { id: 3, date: toDateKey(other), startHour: 9, endHour: 10, type: "COMPANY", title: "점검", description: null, ownerId: 1, ownerName: "김직원", editable: true },
    ]);
    renderPage();
    expect(await screen.findByText("오늘은 등록된 일정이 없습니다.")).toBeInTheDocument();
  });
});
