import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AttendanceRecord, MonthlyAttendance, TodayAttendance } from "../../api/attendance";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));

const api = vi.hoisted(() => ({
  fetchTodayAttendance: vi.fn(),
  clockIn: vi.fn(),
  clockOut: vi.fn(),
  fetchMonthlyAttendance: vi.fn(),
}));
vi.mock("../../api/attendance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/attendance")>();
  return { ...actual, ...api };
});

import { AttendancePage } from "./AttendancePage";

// 오늘 날짜를 기준으로 픽스처를 만든다 (달 이동 없이 이번 달 표에 보이게)
const now = new Date();
const pad = (n: number) => String(n).padStart(2, "0");
const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const monthIso = todayIso.slice(0, 7);
const at = (h: number, m: number) => `${todayIso}T${pad(h)}:${pad(m)}:00`;

const before: TodayAttendance = { date: todayIso, now: at(8, 50), workday: true, record: null, workStart: "09:00", workEnd: "18:00", lateAllowanceMinutes: 10 };
const working: AttendanceRecord = { id: 1, workDate: todayIso, clockIn: at(9, 12), clockOut: null, status: "LATE", workedMinutes: null };
const done: AttendanceRecord = { ...working, clockOut: at(17, 30), status: "LATE_EARLY_LEAVE", workedMinutes: 498 };
const emptyMonth: MonthlyAttendance = { month: monthIso, records: [], summary: { workedDays: 0, lateDays: 0, earlyLeaveDays: 0, totalWorkedMinutes: 0 }, leaves: [] };

describe("AttendancePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchTodayAttendance.mockResolvedValue(before);
    api.fetchMonthlyAttendance.mockResolvedValue(emptyMonth);
  });

  it("출근 전에는 출근 버튼, 누르면 기록되고 근무 중(퇴근 버튼)으로 바뀐다", async () => {
    api.clockIn.mockImplementation(() => {
      api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(10, 0), record: working });
      return Promise.resolve(working);
    });
    render(<AttendancePage />);
    // 카드의 상태 문구 (오늘 표 줄에도 "출근 전" 이 있어 카드 쪽만 고른다)
    expect(await screen.findByText("출근 전", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText(/근무시간 09:00~18:00 · 지각 허용 10분/)).toBeInTheDocument();
    expect(api.fetchMonthlyAttendance).toHaveBeenCalledWith(monthIso);

    await userEvent.click(screen.getByRole("button", { name: "출근" }));
    expect(api.clockIn).toHaveBeenCalledTimes(1);
    // 서버 시각 10:00 − 출근 09:12 = 48분 근무 중, 지각 배지
    expect(await screen.findByText("근무 중 · 48분")).toBeInTheDocument();
    expect(screen.getByText("출근 09:12")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "퇴근" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "출근" })).toBeNull();
    // 표도 다시 읽는다
    expect(api.fetchMonthlyAttendance).toHaveBeenCalledTimes(2);
  });

  it("퇴근은 확인을 거쳐야 기록되고(취소 가능), 18시 전이면 조퇴 안내가 붙으며, 끝나면 버튼이 사라진다", async () => {
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(17, 0), record: working });
    api.clockOut.mockImplementation(() => {
      api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(17, 31), record: done });
      return Promise.resolve(done);
    });
    render(<AttendancePage />);
    // 첫 클릭은 확인 상자만 연다. 취소하면 되돌아간다
    await userEvent.click(await screen.findByRole("button", { name: "퇴근" }));
    expect(api.clockOut).not.toHaveBeenCalled();
    const box = screen.getByRole("group", { name: "퇴근 확인" });
    expect(within(box).getByText("지금 퇴근할까요?")).toBeInTheDocument();
    expect(within(box).getByText("18:00 전이라 조퇴로 기록됩니다.")).toBeInTheDocument();
    await userEvent.click(within(box).getByRole("button", { name: "취소" }));
    expect(screen.queryByRole("group", { name: "퇴근 확인" })).toBeNull();
    expect(api.clockOut).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "퇴근" }));
    await userEvent.click(screen.getByRole("button", { name: "퇴근 확인" }));
    expect(api.clockOut).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("퇴근 완료 · 8시간 18분 근무")).toBeInTheDocument();
    expect(screen.getByText("퇴근 17:30")).toBeInTheDocument();
    expect(screen.getByLabelText("오늘 퇴근 완료")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /출근|퇴근/ })).toBeNull();
  });

  it("18시 이후에 퇴근 확인을 열면 조퇴 안내가 없다", async () => {
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(18, 5), record: working });
    render(<AttendancePage />);
    await userEvent.click(await screen.findByRole("button", { name: "퇴근" }));
    expect(screen.getByText("지금 퇴근할까요?")).toBeInTheDocument();
    expect(screen.queryByText(/조퇴로 기록됩니다/)).toBeNull();
  });

  it("월별 표에 기록·요약이 보이고, 달을 옮기면 그 달을 읽는다", async () => {
    api.fetchMonthlyAttendance.mockResolvedValue({ month: monthIso, records: [done], summary: { workedDays: 1, lateDays: 1, earlyLeaveDays: 1, totalWorkedMinutes: 498 }, leaves: [] });
    render(<AttendancePage />);
    const row = (await screen.findByText("09:12")).closest("tr")!;
    expect(within(row).getByText("17:30")).toBeInTheDocument();
    expect(within(row).getByText("8시간 18분")).toBeInTheDocument();
    expect(within(row).getByText("지각·조퇴")).toBeInTheDocument();
    expect(screen.getByText("1일")).toBeInTheDocument();
    expect(screen.getAllByText("1회")).toHaveLength(2);

    await userEvent.click(screen.getByRole("button", { name: "이전 달" }));
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    await waitFor(() => expect(api.fetchMonthlyAttendance).toHaveBeenLastCalledWith(`${prev.getFullYear()}-${pad(prev.getMonth() + 1)}`));
    await userEvent.click(screen.getByRole("button", { name: "이번 달" }));
    await waitFor(() => expect(api.fetchMonthlyAttendance).toHaveBeenLastCalledWith(monthIso));
  });

  it("표는 11일씩 나뉘고 지난달은 첫 페이지부터, 이번 달은 오늘이 든 페이지부터 보인다", async () => {
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevKey = `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}`;
    const prevDays = new Date(prev.getFullYear(), prev.getMonth() + 1, 0).getDate();
    api.fetchMonthlyAttendance.mockImplementation((month: string) => Promise.resolve({ ...emptyMonth, month }));
    render(<AttendancePage />);
    await screen.findByText("출근 전", { selector: "strong" });
    // 이번 달: 오늘 줄이 보이는 페이지가 열려 있고, 한 페이지는 11줄 이하
    const table = () => screen.getByRole("table");
    await waitFor(() => expect(within(table()).getAllByRole("row").length).toBeGreaterThan(1));
    expect(within(table()).getAllByRole("row").length - 1).toBeLessThanOrEqual(11);
    expect(within(table()).getByText(`${now.getMonth() + 1}/${now.getDate()} (${["일", "월", "화", "수", "목", "금", "토"][now.getDay()]})`)).toBeInTheDocument();

    // 지난달: 1일부터 11일이 첫 페이지, 다음 페이지에 12일
    await userEvent.click(screen.getByRole("button", { name: "이전 달" }));
    await waitFor(() => expect(api.fetchMonthlyAttendance).toHaveBeenLastCalledWith(prevKey));
    await waitFor(() => expect(within(table()).getAllByRole("row")).toHaveLength(12));
    expect(within(table()).getByText(new RegExp(`^${prev.getMonth() + 1}/1 `))).toBeInTheDocument();
    expect(within(table()).queryByText(new RegExp(`^${prev.getMonth() + 1}/12 `))).toBeNull();
    const nav = screen.getByRole("navigation", { name: "페이지 이동" });
    expect(within(nav).getAllByRole("button", { name: /^[0-9]+$/ })).toHaveLength(Math.ceil(prevDays / 11));
    await userEvent.click(within(nav).getByRole("button", { name: "다음 페이지" }));
    expect(within(table()).getByText(new RegExp(`^${prev.getMonth() + 1}/12 `))).toBeInTheDocument();
    expect(within(table()).queryByText(new RegExp(`^${prev.getMonth() + 1}/1 `))).toBeNull();
  });

  it("승인된 휴가 날은 표에 연차·반차·병가 배지로 보인다", async () => {
    api.fetchMonthlyAttendance.mockResolvedValue({ ...emptyMonth, leaves: [{ id: 5, type: "HALF_PM", startDate: todayIso, endDate: todayIso }] });
    render(<AttendancePage />);
    await screen.findByText("출근 전", { selector: "strong" });
    const table = await screen.findByRole("table");
    expect(within(table).getByText("반차(오후)")).toBeInTheDocument();
  });

  it("출근이 거절되면 서버 메시지를 보여준다", async () => {
    const { ApiError } = await import("../../api/client");
    api.clockIn.mockRejectedValue(new ApiError("오늘은 이미 출근했습니다.", 400));
    render(<AttendancePage />);
    await userEvent.click(await screen.findByRole("button", { name: "출근" }));
    expect(await screen.findByText("오늘은 이미 출근했습니다.")).toBeInTheDocument();
  });
});
