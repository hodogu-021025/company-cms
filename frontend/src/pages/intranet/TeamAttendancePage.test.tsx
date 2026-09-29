import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AttendanceCorrection, TeamAttendance, TeamAttendanceMember } from "../../api/attendance";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));

const api = vi.hoisted(() => ({
  fetchTeamAttendance: vi.fn(),
  fetchCorrectionApprovals: vi.fn(),
  approveCorrection: vi.fn(),
  rejectCorrection: vi.fn(),
}));
vi.mock("../../api/attendance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/attendance")>();
  return { ...actual, ...api };
});

import { TeamAttendancePage } from "./TeamAttendancePage";

const now = new Date();
const pad = (n: number) => String(n).padStart(2, "0");
const monthIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
const todayIso = `${monthIso}-${pad(now.getDate())}`;

const summary = { workedDays: 12, lateDays: 0, earlyLeaveDays: 0, totalWorkedMinutes: 5760, overtimeDays: 0, totalOvertimeMinutes: 0, absentDays: 0 };

function member(userId: number, name: string, department: string, today: TeamAttendanceMember["today"], extra: Partial<typeof summary> = {}): TeamAttendanceMember {
  return { userId, name, department, today, summary: { ...summary, ...extra } };
}

const team: TeamAttendance = {
  month: monthIso,
  today: todayIso,
  all: false,
  departments: ["개발팀"],
  members: [
    member(1, "김개발", "개발팀", { state: "WORKING", clockIn: `${todayIso}T09:25:00`, clockOut: null, status: "LATE" }, { lateDays: 2 }),
    member(2, "이개발", "개발팀", { state: "LEAVE", clockIn: null, clockOut: null, status: null }),
    member(3, "박개발", "개발팀", { state: "DONE", clockIn: `${todayIso}T08:50:00`, clockOut: `${todayIso}T18:00:00`, status: "NORMAL" }, { absentDays: 1 }),
  ],
};

const correction: AttendanceCorrection = {
  id: 9,
  userId: 1,
  requesterName: "김개발",
  department: "개발팀",
  workDate: "2026-09-14",
  clockIn: "2026-09-14T09:00:00",
  clockOut: "2026-09-14T18:00:00",
  overtimeEnd: null,
  reason: "외근으로 출근을 못 찍었습니다",
  status: "PENDING",
  deciderName: null,
  decidedAt: null,
  decisionNote: null,
  createdAt: "2026-09-15T10:00:00",
  before: { clockIn: "2026-09-14T09:40:00", clockOut: "2026-09-14T18:00:00", overtimeOnly: false, overtimeStart: null, overtimeEnd: null },
};

function renderPage() {
  return render(
    <MemoryRouter>
      <TeamAttendancePage />
    </MemoryRouter>,
  );
}

describe("TeamAttendancePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchTeamAttendance.mockResolvedValue(team);
    api.fetchCorrectionApprovals.mockResolvedValue([]);
  });

  it("팀원의 오늘 상태와 이번 달 요약을 보여주고, 달을 옮기면 그 달을 읽는다", async () => {
    renderPage();
    const table = await screen.findByRole("table");
    expect(api.fetchTeamAttendance).toHaveBeenCalledWith(monthIso, undefined);

    const kim = within(table).getByRole("row", { name: "김개발" });
    expect(within(kim).getByText("근무 중")).toBeInTheDocument();
    expect(within(kim).getByText(/09:25/)).toHaveTextContent("09:25 · 지각");
    expect(within(kim).getByText("2회")).toBeInTheDocument();
    expect(within(within(table).getByRole("row", { name: "박개발" })).getByText("08:50 ~ 18:00")).toBeInTheDocument();
    expect(within(within(table).getByRole("row", { name: "이개발" })).getByText("휴가")).toBeInTheDocument();

    // 오늘 현황: 상태별 인원
    const overview = screen.getByLabelText("오늘 현황");
    expect(overview).toHaveTextContent("근무 중 1명");
    expect(overview).toHaveTextContent("휴가 1명");
    // 팀장 화면에는 부서 고르기가 없다
    expect(screen.queryByRole("combobox", { name: "부서" })).toBeNull();
    expect(screen.getByText("처리할 정정 요청이 없습니다.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "이전 달" }));
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    await waitFor(() => expect(api.fetchTeamAttendance).toHaveBeenLastCalledWith(`${prev.getFullYear()}-${pad(prev.getMonth() + 1)}`, undefined));
  });

  it("관리자는 부서를 골라 볼 수 있다", async () => {
    api.fetchTeamAttendance.mockResolvedValue({ ...team, all: true, departments: ["개발팀", "영업팀"] });
    renderPage();
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("combobox", { name: "부서" }));
    await userEvent.click(screen.getByRole("option", { name: "영업팀" }));
    await waitFor(() => expect(api.fetchTeamAttendance).toHaveBeenLastCalledWith(monthIso, "영업팀"));
  });

  it("정정 요청을 기존 기록과 함께 보여주고, 승인하면 표를 다시 읽으며 반려는 사유가 필요하다", async () => {
    api.fetchCorrectionApprovals.mockResolvedValue([
      correction,
      { ...correction, id: 10, requesterName: "박개발", workDate: "2026-09-15", before: null },
      {
        ...correction, id: 11, requesterName: "최개발", workDate: "2026-09-16", clockIn: null, clockOut: null, overtimeEnd: "2026-09-16T21:30:00",
        before: { clockIn: "2026-09-16T19:00:00", clockOut: "2026-09-16T19:00:00", overtimeOnly: true, overtimeStart: "2026-09-16T19:00:00", overtimeEnd: "2026-09-17T00:00:00" },
      },
    ]);
    api.approveCorrection.mockResolvedValue({ ...correction, status: "APPROVED" });
    api.rejectCorrection.mockResolvedValue({ ...correction, id: 10, status: "REJECTED" });
    renderPage();

    const first = await screen.findByRole("listitem", { name: "김개발 2026-09-14 정정 요청" });
    expect(first).toHaveTextContent("기존 09:40 ~ 18:00");
    expect(first).toHaveTextContent("09:00 ~ 18:00");
    expect(first).toHaveTextContent("외근으로 출근을 못 찍었습니다");
    expect(screen.getByRole("listitem", { name: "박개발 2026-09-15 정정 요청" })).toHaveTextContent("기록 없음");
    // 초과 근무 종료만 고치는 요청: 기존 기록의 자동 종료(24:00)와 요청한 종료 시각
    expect(screen.getByRole("listitem", { name: "최개발 2026-09-16 정정 요청" })).toHaveTextContent("기존 초과 근무 19:00 ~ 24:00");
    expect(screen.getByRole("listitem", { name: "최개발 2026-09-16 정정 요청" })).toHaveTextContent("초과 근무 종료 21:30");

    const calls = api.fetchTeamAttendance.mock.calls.length;
    await userEvent.click(within(first).getByRole("button", { name: "승인" }));
    await waitFor(() => expect(api.approveCorrection).toHaveBeenCalledWith(9));
    await waitFor(() => expect(api.fetchTeamAttendance.mock.calls.length).toBeGreaterThan(calls));

    const second = screen.getByRole("listitem", { name: "박개발 2026-09-15 정정 요청" });
    await userEvent.click(within(second).getByRole("button", { name: "반려" }));
    expect(within(second).getByRole("button", { name: "반려 확정" })).toBeDisabled();
    await userEvent.type(within(second).getByLabelText("반려 사유"), "증빙 필요");
    await userEvent.click(within(second).getByRole("button", { name: "반려 확정" }));
    await waitFor(() => expect(api.rejectCorrection).toHaveBeenCalledWith(10, "증빙 필요"));
  });
});
