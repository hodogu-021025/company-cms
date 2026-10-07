import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
  startOvertime: vi.fn(),
  endOvertime: vi.fn(),
  fetchMyCorrections: vi.fn(),
  requestCorrection: vi.fn(),
  cancelCorrection: vi.fn(),
}));
vi.mock("../../api/attendance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/attendance")>();
  return { ...actual, ...api };
});

import { clearHolidays, primeHolidays } from "../../api/holidays";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { AttendancePage } from "./AttendancePage";

function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{pathname + search}</div>;
}

function renderPage(entry = "/intranet/attendance") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="*" element={<><AttendancePage /><Where /></>} />
      </Routes>
    </MemoryRouter>,
  );
}

// 오늘 날짜를 기준으로 픽스처를 만든다 (달 이동 없이 이번 달 표에 보이게)
const now = new Date();
const pad = (n: number) => String(n).padStart(2, "0");
const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const monthIso = todayIso.slice(0, 7);
const at = (h: number, m: number) => `${todayIso}T${pad(h)}:${pad(m)}:00`;

const before: TodayAttendance = { date: todayIso, now: at(8, 50), workday: true, record: null, workStart: "09:00", workEnd: "18:00", lunchStart: "12:00", lunchEnd: "13:00", lateAllowanceMinutes: 10 };
const working: AttendanceRecord = { id: 1, workDate: todayIso, clockIn: at(9, 12), clockOut: null, status: "LATE", workedMinutes: null, overtimeStart: null, overtimeEnd: null, overtimeMinutes: 0, overtimeOnly: false };
const done: AttendanceRecord = { ...working, clockOut: at(17, 30), status: "LATE_EARLY_LEAVE", workedMinutes: 498 };
// 기본은 오늘 입사: 지난 날짜는 결근이 아니라 "-" 로 보인다
const emptyMonth: MonthlyAttendance = { month: monthIso, records: [], summary: { workedDays: 0, lateDays: 0, earlyLeaveDays: 0, totalWorkedMinutes: 0, overtimeDays: 0, totalOvertimeMinutes: 0, absentDays: 0 }, leaves: [], joinedOn: todayIso };

const noCorrections = { content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 };

// 오늘 카드의 현황 막대(장식이라 aria-hidden) 안에 칠해진 구간들
function barSegments(card: HTMLElement): Element[] {
  const bar = card.querySelector("div[aria-hidden='true']");
  if (!bar) throw new Error("현황 막대가 없습니다");
  return Array.from(bar.children);
}

describe("AttendancePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearHolidays();
    api.fetchTodayAttendance.mockResolvedValue(before);
    api.fetchMonthlyAttendance.mockResolvedValue(emptyMonth);
    api.fetchMyCorrections.mockResolvedValue(noCorrections);
  });

  it("자정 자동 종료 알림에서 들어오면 그 날의 양식이 열리고, 초과 근무 종료만 비워 둔 채 실제 끝난 시각을 적는다", async () => {
    // 지난달 어느 날: 출퇴근 뒤 19:00 에 시작한 초과 근무가 다음 날 00:00(24:00)에 자동 종료됐다
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 10);
    const day = `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-10`;
    const next = `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-11`;
    const autoEnded: AttendanceRecord = {
      id: 3, workDate: day, clockIn: `${day}T09:00:00`, clockOut: `${day}T18:00:00`, status: "NORMAL", workedMinutes: 480,
      overtimeStart: `${day}T19:00:00`, overtimeEnd: `${next}T00:00:00`, overtimeMinutes: 300, overtimeOnly: false,
    };
    api.fetchMonthlyAttendance.mockImplementation((month: string) =>
      Promise.resolve(month === day.slice(0, 7) ? { ...emptyMonth, month, records: [autoEnded], joinedOn: "2020-01-01" } : emptyMonth),
    );
    api.requestCorrection.mockResolvedValue({});
    renderPage(`/intranet/attendance?correct=${day}`);

    const form = await screen.findByRole("form", { name: "근태 정정 요청" });
    expect(api.fetchMonthlyAttendance).toHaveBeenCalledWith(day.slice(0, 7));
    // 주소에서는 빠진다 (새로고침해도 다시 열리지 않게)
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/intranet\/attendance$/);
    expect(form).toHaveTextContent("지금 기록 09:00 ~ 18:00 · 초과 근무 19:00 ~ 24:00");
    const end = within(form).getByLabelText("초과 근무 종료");
    expect(end).toHaveValue("");
    // 시작(19:00)보다 이르면 요청할 수 없다
    fireEvent.change(end, { target: { value: "18:30" } });
    await userEvent.type(within(form).getByLabelText("사유"), "21시 30분에 끝남");
    expect(within(form).getByRole("button", { name: "요청" })).toBeDisabled();
    fireEvent.change(end, { target: { value: "21:30" } });
    await userEvent.click(within(form).getByRole("button", { name: "요청" }));
    await waitFor(() =>
      expect(api.requestCorrection).toHaveBeenCalledWith({ workDate: day, clockIn: "09:00", clockOut: "18:00", overtimeEnd: "21:30", reason: "21시 30분에 끝남" }),
    );
  });

  it("지난달 1일 이전 날짜에는 정정 버튼이 없고, 승인된 요청은 덮어쓰기 전 기록을 보여준다", async () => {
    // 두 달 전 기록: 정정할 수 없다
    const old = new Date(now.getFullYear(), now.getMonth() - 2, 10);
    const oldDay = `${old.getFullYear()}-${pad(old.getMonth() + 1)}-10`;
    const oldRecord: AttendanceRecord = {
      id: 9, workDate: oldDay, clockIn: `${oldDay}T09:00:00`, clockOut: `${oldDay}T18:00:00`, status: "NORMAL", workedMinutes: 480,
      overtimeStart: null, overtimeEnd: null, overtimeMinutes: 0, overtimeOnly: false,
    };
    api.fetchMonthlyAttendance.mockImplementation((month: string) =>
      Promise.resolve(month === oldDay.slice(0, 7) ? { ...emptyMonth, month, records: [oldRecord], joinedOn: "2020-01-01" } : emptyMonth),
    );
    api.fetchMyCorrections.mockResolvedValue({
      content: [
        {
          id: 3, userId: 1, requesterName: null, department: null, workDate: todayIso, clockIn: at(8, 58), clockOut: at(18, 0), overtimeEnd: null,
          reason: "외근", status: "APPROVED", deciderName: "개발팀장", decidedAt: at(19, 0), decisionNote: null, createdAt: at(18, 30),
          before: { clockIn: at(9, 40), clockOut: at(18, 0), overtimeOnly: false, overtimeStart: null, overtimeEnd: null },
        },
      ],
      page: 0, size: 10, totalElements: 1, totalPages: 1,
    });
    renderPage();
    const mine = await screen.findByRole("region", { name: "내 정정 요청" });
    expect(mine).toHaveTextContent("기존 09:40 ~ 18:00");

    await userEvent.click(screen.getByRole("button", { name: "이전 달" }));
    await userEvent.click(screen.getByRole("button", { name: "이전 달" }));
    // 그 달 표가 그려졌는지 (날짜 칸 "M/10")
    await screen.findByText(`${old.getMonth() + 1}/10`);
    expect(screen.queryByRole("button", { name: `${old.getMonth() + 1}월 10일 정정 요청` })).toBeNull();
  });

  it("초과 근무만 한 날은 출퇴근 칸 없이 초과 근무 종료만 요청한다", async () => {
    const onlyDay = todayIso;
    const onlyRecord: AttendanceRecord = {
      id: 4, workDate: onlyDay, clockIn: at(19, 0), clockOut: at(19, 0), status: "NORMAL", workedMinutes: 0,
      overtimeStart: at(19, 0), overtimeEnd: at(20, 30), overtimeMinutes: 90, overtimeOnly: true,
    };
    api.fetchMonthlyAttendance.mockResolvedValue({ ...emptyMonth, records: [onlyRecord] });
    api.requestCorrection.mockResolvedValue({});
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: `${now.getMonth() + 1}월 ${now.getDate()}일 정정 요청` }));
    const form = screen.getByRole("form", { name: "근태 정정 요청" });
    expect(within(form).queryByLabelText("출근")).toBeNull();
    expect(within(form).getByLabelText("초과 근무 종료")).toHaveValue("20:30");
    fireEvent.change(within(form).getByLabelText("초과 근무 종료"), { target: { value: "20:00" } });
    await userEvent.type(within(form).getByLabelText("사유"), "20시에 끝남");
    await userEvent.click(within(form).getByRole("button", { name: "요청" }));
    await waitFor(() =>
      expect(api.requestCorrection).toHaveBeenCalledWith({ workDate: onlyDay, clockIn: null, clockOut: null, overtimeEnd: "20:00", reason: "20시에 끝남" }),
    );
  });

  it("표의 정정 버튼으로 그 날 시각을 고쳐 요청하고, 대기 중인 날은 정정 대기로 보이며 취소할 수 있다", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    api.fetchMonthlyAttendance.mockResolvedValue({ ...emptyMonth, records: [done] });
    const pending = {
      id: 7, userId: 1, requesterName: null, department: null, workDate: todayIso, clockIn: at(8, 59), clockOut: at(17, 30),
      reason: "외근", status: "PENDING", deciderName: null, decidedAt: null, decisionNote: null, createdAt: at(18, 0), before: null,
    };
    api.requestCorrection.mockImplementation(() => {
      api.fetchMyCorrections.mockResolvedValue({ content: [pending], page: 0, size: 10, totalElements: 1, totalPages: 1 });
      return Promise.resolve(pending);
    });
    api.cancelCorrection.mockResolvedValue(undefined);
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: `${now.getMonth() + 1}월 ${now.getDate()}일 정정 요청` }));
    const form = screen.getByRole("form", { name: "근태 정정 요청" });
    // 지금 기록 시각으로 채워져 있다
    expect(within(form).getByLabelText("출근")).toHaveValue("09:12");
    expect(within(form).getByLabelText("퇴근")).toHaveValue("17:30");
    fireEvent.change(within(form).getByLabelText("출근"), { target: { value: "08:59" } });
    await userEvent.type(within(form).getByLabelText("사유"), "외근");
    await userEvent.click(within(form).getByRole("button", { name: "요청" }));

    await waitFor(() => expect(api.requestCorrection).toHaveBeenCalledWith({ workDate: todayIso, clockIn: "08:59", clockOut: "17:30", overtimeEnd: null, reason: "외근" }));
    expect(await screen.findByRole("status")).toHaveTextContent("정정 요청을 보냈습니다.");
    expect(screen.queryByRole("form", { name: "근태 정정 요청" })).toBeNull();
    // 표에는 정정 대기, 아래 목록에는 승인 대기 요청과 취소 버튼
    expect(await screen.findByText("정정 대기")).toBeInTheDocument();
    const mine = screen.getByRole("region", { name: "내 정정 요청" });
    expect(within(mine).getByText("승인 대기")).toBeInTheDocument();
    await userEvent.click(within(mine).getByRole("button", { name: `${todayIso} 정정 요청 취소` }));
    await waitFor(() => expect(api.cancelCorrection).toHaveBeenCalledWith(7));
  });

  // 대기 중 표시는 서버가 월 기록에 실어 주는 날짜로 한다 (내 요청 목록 첫 쪽에 없는 요청도)
  it("월 기록에 실린 대기 중 날짜는 내 요청 목록에 없어도 정정 대기로 보인다", async () => {
    api.fetchMonthlyAttendance.mockResolvedValue({ ...emptyMonth, records: [done], pendingCorrectionDates: [todayIso] });
    renderPage();
    expect(await screen.findByText("정정 대기")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: `${now.getMonth() + 1}월 ${now.getDate()}일 정정 요청` })).toBeNull();
  });

  it("월 기록이나 오늘 근무를 못 읽으면 로딩이 멈추지 않고 다시 시도할 수 있다", async () => {
    api.fetchMonthlyAttendance.mockRejectedValueOnce(new Error("down")).mockResolvedValue({ ...emptyMonth, records: [done] });
    api.fetchTodayAttendance.mockRejectedValueOnce(new Error("down")).mockResolvedValue(before);
    renderPage();
    const retries = await screen.findAllByRole("button", { name: "다시 시도" });
    expect(retries).toHaveLength(2);
    expect(screen.getByText("근태 기록을 불러오지 못했습니다.")).toBeInTheDocument();
    expect(screen.getByText("오늘 근태를 불러오지 못했습니다.")).toBeInTheDocument();
    for (const button of retries) await userEvent.click(button);
    await waitFor(() => expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull());
    expect(await screen.findByRole("button", { name: `${now.getMonth() + 1}월 ${now.getDate()}일 정정 요청` })).toBeInTheDocument();
  });

  it("공휴일은 오늘 줄과 기록 표에 이름으로 나온다", async () => {
    // 공휴일은 서버에서 받는다. 테스트에서는 표를 직접 채운다 (오늘을 공휴일로 둔다)
    primeHolidays([{ date: todayIso, name: "테스트공휴일" }]);

    renderPage();
    await waitFor(() => expect(api.fetchMonthlyAttendance).toHaveBeenCalled());

    // 오늘 줄(카드)과 표의 상태 칸 두 곳에 나온다
    expect(await screen.findAllByText("테스트공휴일")).toHaveLength(2);
  });

  it("근무 중인데 점심시간이면 상태를 '점심시간'으로 띄우고, 멈춘 근무 시간과 다시 세는 시각을 곁들인다", async () => {
    // 09:12 출근, 지금 12:30 → 점심 전까지 2시간 48분에서 멈춰 있다
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(12, 30), record: working });
    renderPage();
    expect(await screen.findByText("점심시간", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText("2시간 48분 근무 · 13:00부터 다시 셉니다")).toBeInTheDocument();
    expect(screen.queryByText(/근무 중$/, { selector: "strong" })).toBeNull();
    // 근무 중이므로 퇴근 버튼은 그대로
    expect(screen.getByRole("button", { name: "퇴근" })).toBeInTheDocument();
  });

  it("출근 전에는 출근 버튼, 누르면 기록되고 근무 중(퇴근 버튼)으로 바뀐다", async () => {
    api.clockIn.mockImplementation(() => {
      api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(10, 0), record: working });
      return Promise.resolve(working);
    });
    renderPage();
    // 카드의 상태 문구 (오늘 표 줄에도 "출근 전" 이 있어 카드 쪽만 고른다)
    expect(await screen.findByText("출근 전", { selector: "strong" })).toBeInTheDocument();
    expect(api.fetchMonthlyAttendance).toHaveBeenCalledWith(monthIso);

    await userEvent.click(screen.getByRole("button", { name: "출근" }));
    expect(api.clockIn).toHaveBeenCalledTimes(1);
    // 서버 시각 10:00 − 출근 09:12 = 48분 근무 중. 지각 판정은 카드가 아니라 아래 표에서 본다
    const workingStatus = await screen.findByText("48분 근무 중");
    expect(within(workingStatus.parentElement as HTMLElement).queryByText("지각")).toBeNull();
    // 카드의 출근 시각 (라벨과 값이 나뉘어 있다)
    expect(within(screen.getByLabelText("오늘 근태")).getByText("09:12")).toBeInTheDocument();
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
    renderPage();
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
    // 상태 문구는 "퇴근 완료"만. 근무 시간과 판정 배지는 카드에서 빠지고 아래 표에서 본다
    const doneStatus = await screen.findByText("퇴근 완료", { selector: "strong" });
    expect(doneStatus).toBeInTheDocument();
    expect(screen.queryByText(/8시간 18분 근무/)).toBeNull();
    expect(within(doneStatus.parentElement as HTMLElement).queryByText("지각")).toBeNull();
    expect(within(screen.getByLabelText("오늘 근태")).getByText("17:30")).toBeInTheDocument();
    // 퇴근 뒤에는 초과 근무 버튼이 자리하지만, 18:00 전이라 아직 누를 수 없다
    const overtimeButton = screen.getByRole("button", { name: "초과 근무" });
    expect(overtimeButton).toBeDisabled();
    await userEvent.click(overtimeButton);
    expect(api.startOvertime).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /^출근$|^퇴근$/ })).toBeNull();
  });

  it("근태 실시간 신호가 오면 오늘 근태와 월별 표를 다시 읽는다", async () => {
    renderPage();
    await screen.findByLabelText("오늘 근태");
    await waitFor(() => expect(api.fetchMonthlyAttendance).toHaveBeenCalledTimes(1));
    const todayCalls = api.fetchTodayAttendance.mock.calls.length;

    // 18:00 자동 퇴근이나 다른 기기의 출퇴근을 서버가 알려 온 상황
    window.dispatchEvent(new Event("attendance-changed"));

    await waitFor(() => expect(api.fetchTodayAttendance.mock.calls.length).toBe(todayCalls + 1));
    await waitFor(() => expect(api.fetchMonthlyAttendance).toHaveBeenCalledTimes(2));
  });

  it("지난달을 보고 있으면 신호가 와도 오늘 근태만 다시 읽고 월별 표는 읽지 않는다", async () => {
    renderPage();
    await screen.findByLabelText("오늘 근태");
    await waitFor(() => expect(api.fetchMonthlyAttendance).toHaveBeenCalledTimes(1));
    // 두 달 전으로 옮긴다 (오늘·어제가 든 달이 아니다)
    await userEvent.click(screen.getByRole("button", { name: "이전 달" }));
    await userEvent.click(screen.getByRole("button", { name: "이전 달" }));
    await waitFor(() => expect(api.fetchMonthlyAttendance).toHaveBeenCalledTimes(3));
    const todayCalls = api.fetchTodayAttendance.mock.calls.length;

    window.dispatchEvent(new Event("attendance-changed"));

    await waitFor(() => expect(api.fetchTodayAttendance.mock.calls.length).toBe(todayCalls + 1));
    expect(api.fetchMonthlyAttendance).toHaveBeenCalledTimes(3);
  });

  it("근무 종료 시각이 지났는데 아직 퇴근 전이면 자동 퇴근 결과를 다시 읽는다", async () => {
    // 18:05 인데 기록이 열려 있다 = 서버의 18:00 자동 퇴근이 화면에 아직 반영되지 않았다
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(18, 5), record: working });

    renderPage();
    await screen.findByLabelText("오늘 근태");

    await waitFor(() => expect(api.fetchTodayAttendance.mock.calls.length).toBeGreaterThanOrEqual(2));
  });

  it("서버가 기록을 닫지 않았으면 다시 읽기를 한 번만 하고, 퇴근 확인 상자가 닫히지 않는다", async () => {
    // 18시에 서버가 꺼져 있어 자동 퇴근이 돌지 않은 경우: 다시 읽어도 여전히 열려 있다
    api.fetchTodayAttendance.mockImplementation(() => Promise.resolve({ ...before, now: at(18, 5 + api.fetchTodayAttendance.mock.calls.length), record: working }));
    renderPage();
    await waitFor(() => expect(api.fetchTodayAttendance).toHaveBeenCalledTimes(2));
    await userEvent.click(await screen.findByRole("button", { name: "퇴근" }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(api.fetchTodayAttendance).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("group", { name: "퇴근 확인" })).toBeInTheDocument();
  });

  it("근무 종료 뒤에 출근한 기록은 다시 읽지 않고 퇴근 확인을 거쳐 퇴근한다", async () => {
    // 20:20 출근(서버 자동 퇴근 대상이 아니다), 지금 20:31
    const evening: AttendanceRecord = { ...working, clockIn: at(20, 20), status: "NORMAL" };
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(20, 31), record: evening });
    api.clockOut.mockImplementation(() => {
      api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(20, 32), record: { ...evening, clockOut: at(20, 32), workedMinutes: 12 } });
      return Promise.resolve({ ...evening, clockOut: at(20, 32), workedMinutes: 12 });
    });
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "퇴근" }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(api.fetchTodayAttendance).toHaveBeenCalledTimes(1);
    await userEvent.click(within(screen.getByRole("group", { name: "퇴근 확인" })).getByRole("button", { name: "퇴근 확인" }));
    expect(api.clockOut).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("퇴근 완료", { selector: "strong" })).toBeInTheDocument();
    expect(screen.queryByText(/12분 근무/)).toBeNull();
  });

  it("점심시간은 근무 시간에서 빠지고 현황 막대에도 표시된다", async () => {
    // 09:00 출근, 지금 14:00 → 5시간 중 점심 1시간을 뺀 4시간
    const since9: AttendanceRecord = { ...working, clockIn: at(9, 0), status: "NORMAL" };
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(14, 0), record: since9 });

    renderPage();

    const card = await screen.findByLabelText("오늘 근태");
    // 막대에 출근 표시와 출근 시각이 붙는다
    expect(within(card).getByText("출근")).toBeInTheDocument();
    expect(within(card).getByText("09:00")).toBeInTheDocument();
    // 빗금 구간 위에 이름과 시작~끝 시각이 두 줄로 붙는다 (아래 눈금에는 없다)
    expect(within(card).getByText("점심시간")).toBeInTheDocument();
    expect(within(card).getByText("12:00~13:00")).toBeInTheDocument();
    expect(within(card).queryByText("12:00")).toBeNull();
  });

  it("일찍 퇴근한 뒤 18:00 이 되면 초과 근무 버튼이 눌리게 바뀐다", async () => {
    const minuteTicks: (() => void)[] = [];
    const realSetInterval = window.setInterval.bind(window);
    const spy = vi.spyOn(window, "setInterval").mockImplementation(((handler: TimerHandler, timeout?: number, ...rest: unknown[]) => {
      if (timeout === 60_000 && typeof handler === "function") minuteTicks.push(handler as () => void);
      return realSetInterval(handler, timeout, ...rest);
    }) as typeof window.setInterval);
    try {
      api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(17, 59), record: done });
      renderPage();
      expect(await screen.findByRole("button", { name: "초과 근무" })).toBeDisabled();
      await waitFor(() => expect(minuteTicks.length).toBeGreaterThan(0));
      act(() => minuteTicks[minuteTicks.length - 1]());
      await waitFor(() => expect(screen.getByRole("button", { name: "초과 근무" })).toBeEnabled());
    } finally {
      spy.mockRestore();
    }
  });

  it("주말에는 18:00 전에도 퇴근 뒤 초과 근무를 누를 수 있다", async () => {
    api.fetchTodayAttendance.mockResolvedValue({ ...before, workday: false, now: at(15, 0), record: { ...done, status: "NORMAL" } });
    renderPage();
    expect(await screen.findByRole("button", { name: "초과 근무" })).toBeEnabled();
  });

  it("초과 근무는 퇴근 뒤 버튼으로 시작하고 끝낸다", async () => {
    // 18:00 자동 퇴근이 끝난 상태
    const autoClosed: AttendanceRecord = { ...working, clockOut: at(18, 0), status: "LATE", workedMinutes: 528 };
    const running: AttendanceRecord = { ...autoClosed, overtimeStart: at(18, 0) };
    const ended: AttendanceRecord = { ...running, overtimeEnd: at(20, 0), overtimeMinutes: 120 };
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(18, 1), record: autoClosed });
    api.startOvertime.mockImplementation(() => {
      api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(18, 2), record: running });
      return Promise.resolve(running);
    });
    api.endOvertime.mockImplementation(() => {
      api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(20, 1), record: ended });
      return Promise.resolve(ended);
    });

    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "초과 근무" }));
    expect(api.startOvertime).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("초과 근무 중")).toBeInTheDocument();
    // 막대에는 초과 근무를 그리지 않는다: 구간은 정규 근무와 점심시간 둘뿐이고, 초과 이름·시각도 없다
    const card = screen.getByLabelText("오늘 근태");
    expect(barSegments(card)).toHaveLength(2);
    expect(within(card).queryByText(/^초과 \d|^초과$/)).toBeNull();
    expect(within(card).queryByText(/~18:02/)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "초과 근무 종료" }));
    expect(api.endOvertime).toHaveBeenCalledTimes(1);
    // 끝나도 막대는 그대로 09:00~18:00 이다
    expect(await screen.findByLabelText("오늘 퇴근 완료")).toBeInTheDocument();
    const doneCard = screen.getByLabelText("오늘 근태");
    expect(barSegments(doneCard)).toHaveLength(2);
    expect(within(doneCard).queryByText(/~20:00/)).toBeNull();
  });

  it("출근 없이 초과 근무만 하는 중에도 막대는 비어 있고 근무 시간 양끝만 보인다", async () => {
    const overtimeOnly: AttendanceRecord = { ...working, clockIn: at(19, 0), clockOut: at(19, 0), status: "NORMAL", workedMinutes: 0, overtimeStart: at(19, 0), overtimeOnly: true };
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(19, 30), record: overtimeOnly });
    renderPage();

    const card = await screen.findByLabelText("오늘 근태");
    await within(card).findByText("초과 근무 중");
    // 점심시간 빗금만 있다
    expect(barSegments(card)).toHaveLength(1);
    expect(within(card).getByText("09:00")).toBeInTheDocument();
    expect(within(card).getByText("18:00")).toBeInTheDocument();
  });

  it("근무 종료 전에 시작하고 끝난 초과 근무는 막대에 초과 표시를 붙이지 않는다", async () => {
    // 14:57 출근, 14:58 퇴근 뒤 바로 초과 근무를 눌렀다 끈 기록
    const early: AttendanceRecord = { ...working, clockIn: at(14, 57), clockOut: at(14, 58), status: "LATE_EARLY_LEAVE", workedMinutes: 0, overtimeStart: at(14, 58), overtimeEnd: at(14, 58), overtimeMinutes: 0 };
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(15, 0), record: early });
    renderPage();

    const card = await screen.findByLabelText("오늘 근태");
    expect(await within(card).findByText("퇴근 완료", { selector: "strong" })).toBeInTheDocument();
    expect(within(card).queryByText(/^초과/)).toBeNull();
    expect(within(card).queryByText(/~14:58/)).toBeNull();
  });

  it("초과 근무는 표와 월 요약에 따로 표시된다", async () => {
    // 09:12 출근 20:30 퇴근 → 18:00 뒤 2시간 30분이 초과
    const overtime: AttendanceRecord = { ...working, clockOut: at(18, 0), status: "LATE", workedMinutes: 528, overtimeStart: at(18, 0), overtimeEnd: at(20, 30), overtimeMinutes: 150 };
    api.fetchMonthlyAttendance.mockResolvedValue({
      month: monthIso,
      records: [overtime],
      summary: { workedDays: 1, lateDays: 1, earlyLeaveDays: 0, totalWorkedMinutes: 528, overtimeDays: 1, totalOvertimeMinutes: 150, absentDays: 0 },
      leaves: [],
      joinedOn: todayIso,
    });

    renderPage();

    const row = (await screen.findByText("09:12")).closest("tr")!;
    // 근무시간 오른쪽의 초과 근무 칸에 따로 나온다
    const cells = within(row).getAllByRole("cell").map((c) => c.textContent);
    expect(cells.slice(3, 5)).toEqual(["8시간 48분", "2시간 30분"]);
    expect(within(row).getByTitle("초과 근무")).toHaveTextContent("2시간 30분");
    expect(within(screen.getByRole("table")).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["날짜", "출근", "퇴근", "근무시간", "초과 근무", "상태", ""]);
    // 월 요약은 합계 시간만 보인다 (일수는 붙이지 않는다)
    const summary = screen.getByText("초과 근무", { selector: "dt" }).parentElement as HTMLElement;
    expect(within(summary).getByRole("definition")).toHaveTextContent(/^2시간 30분$/);
  });

  it("자정을 넘겨 일하는 중이면 어제 기록이 보이고 초과 근무가 쌓인다", async () => {
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterdayIso = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;
    const openYesterday: AttendanceRecord = {
      id: 9,
      workDate: yesterdayIso,
      clockIn: `${yesterdayIso}T09:00:00`,
      clockOut: null,
      status: "NORMAL",
      workedMinutes: null,
      overtimeStart: null,
      overtimeEnd: null,
      overtimeMinutes: 0,
      overtimeOnly: false,
    };
    // 서버 시각은 오늘 01:00 — 어제 출근한 기록이 아직 열려 있다
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(1, 0), record: openYesterday });

    renderPage();

    expect(await screen.findByText(/출근, 아직 퇴근 전/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "퇴근" })).toBeInTheDocument();
    // 초과 근무는 버튼을 눌러야 쌓이므로 아직 타일이 없다
    expect(within(screen.getByLabelText("오늘 근태")).queryByText("초과")).toBeNull();
  });

  it("18시 이후에 퇴근 확인을 열면 조퇴 안내가 없다", async () => {
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(18, 5), record: working });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "퇴근" }));
    expect(screen.getByText("지금 퇴근할까요?")).toBeInTheDocument();
    expect(screen.queryByText(/조퇴로 기록됩니다/)).toBeNull();
  });

  it("월별 표에 기록·요약이 보이고, 달을 옮기면 그 달을 읽는다", async () => {
    api.fetchMonthlyAttendance.mockResolvedValue({ month: monthIso, records: [done], summary: { workedDays: 1, lateDays: 1, earlyLeaveDays: 1, totalWorkedMinutes: 498, overtimeDays: 0, totalOvertimeMinutes: 0, absentDays: 0 }, leaves: [], joinedOn: todayIso });
    renderPage();
    const row = (await screen.findByText("09:12")).closest("tr")!;
    expect(within(row).getByText("17:30")).toBeInTheDocument();
    expect(within(row).getByText("8시간 18분")).toBeInTheDocument();
    // 지각과 조퇴는 배지 두 개로 따로 붙는다
    expect(within(row).getByText("지각")).toBeInTheDocument();
    expect(within(row).getByText("조퇴")).toBeInTheDocument();
    expect(within(row).queryByText("지각·조퇴")).toBeNull();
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
    renderPage();
    await screen.findByText("출근 전", { selector: "strong" });
    // 이번 달: 오늘 줄이 보이는 페이지가 열려 있고, 한 페이지는 11줄 이하
    const table = () => screen.getByRole("table");
    await waitFor(() => expect(within(table()).getAllByRole("row").length).toBeGreaterThan(1));
    expect(within(table()).getAllByRole("row").length - 1).toBeLessThanOrEqual(11);
    expect(within(table()).getByText(`${now.getMonth() + 1}/${now.getDate()}`)).toBeInTheDocument();

    // 지난달: 1일부터 11일이 첫 페이지, 다음 페이지에 12일
    await userEvent.click(screen.getByRole("button", { name: "이전 달" }));
    await waitFor(() => expect(api.fetchMonthlyAttendance).toHaveBeenLastCalledWith(prevKey));
    await waitFor(() => expect(within(table()).getAllByRole("row")).toHaveLength(12));
    expect(within(table()).getByText(new RegExp(`^${prev.getMonth() + 1}/1$`))).toBeInTheDocument();
    expect(within(table()).queryByText(new RegExp(`^${prev.getMonth() + 1}/12$`))).toBeNull();
    const nav = screen.getByRole("navigation", { name: "페이지 이동" });
    expect(within(nav).getAllByRole("button", { name: /^[0-9]+$/ })).toHaveLength(Math.ceil(prevDays / 11));
    await userEvent.click(within(nav).getByRole("button", { name: "다음 페이지" }));
    expect(within(table()).getByText(new RegExp(`^${prev.getMonth() + 1}/12$`))).toBeInTheDocument();
    expect(within(table()).queryByText(new RegExp(`^${prev.getMonth() + 1}/1$`))).toBeNull();
  });

  it("입사 뒤 지난 근무일에 기록·휴가가 없으면 결근 배지, 입사 전은 - 이고, 요약에 결근 일수가 나온다", async () => {
    // 지난달 10일 입사: 1~9일은 입사 전, 10일부터 기록 없는 평일은 결근
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevKey = `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}`;
    const firstWeekday = (from: number) => {
      for (let day = from; ; day++) {
        const d = new Date(prev.getFullYear(), prev.getMonth(), day);
        if (d.getDay() !== 0 && d.getDay() !== 6) return day;
      }
    };
    const beforeJoin = firstWeekday(1);
    const afterJoin = firstWeekday(10);
    api.fetchMonthlyAttendance.mockImplementation((month: string) =>
      Promise.resolve(
        month === prevKey
          ? { ...emptyMonth, month, joinedOn: `${prevKey}-10`, summary: { ...emptyMonth.summary, absentDays: 7 } }
          : { ...emptyMonth, month },
      ),
    );
    renderPage();
    await screen.findByText("출근 전", { selector: "strong" });
    await userEvent.click(screen.getByRole("button", { name: "이전 달" }));
    await waitFor(() => expect(api.fetchMonthlyAttendance).toHaveBeenLastCalledWith(prevKey));
    expect(await screen.findByText("7일")).toBeInTheDocument();
    expect(screen.getByText("결근", { selector: "dt" })).toBeInTheDocument();

    const table = screen.getByRole("table");
    const rowOf = (day: number) => within(table).getByText(new RegExp(`^${prev.getMonth() + 1}/${day}$`)).closest("tr")!;
    expect(within(rowOf(beforeJoin)).queryByText("결근")).toBeNull();
    expect(within(rowOf(beforeJoin)).getAllByRole("cell")[5]).toHaveTextContent("-");
    // 결근 날짜가 있는 페이지로 간다 (10일 이후면 두 번째 페이지일 수 있다)
    if (afterJoin > 11) await userEvent.click(within(screen.getByRole("navigation", { name: "페이지 이동" })).getByRole("button", { name: "다음 페이지" }));
    expect(within(rowOf(afterJoin)).getByText("결근")).toBeInTheDocument();
    expect(screen.queryByText("기록 없음")).toBeNull();
  });

  it("승인된 휴가 날은 표에 연차·반차·병가 배지로 보인다", async () => {
    api.fetchMonthlyAttendance.mockResolvedValue({ ...emptyMonth, leaves: [{ id: 5, type: "HALF_PM", startDate: todayIso, endDate: todayIso }] });
    renderPage();
    await screen.findByText("출근 전", { selector: "strong" });
    const table = await screen.findByRole("table");
    expect(within(table).getByText("반차(오후)")).toBeInTheDocument();
  });

  it("근무일 점심시간에는 출근 버튼 대신 누를 수 없는 점심시간 버튼이 있다", async () => {
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(12, 30) });
    renderPage();

    const lunch = await screen.findByRole("button", { name: "점심시간" });
    expect(lunch).toBeDisabled();
    expect(screen.queryByRole("button", { name: "출근" })).toBeNull();
    await userEvent.click(lunch);
    expect(api.clockIn).not.toHaveBeenCalled();
  });

  it("점심시간이 끝나면(13:00) 다시 출근 버튼이 나온다", async () => {
    // 카드의 1분 시계를 붙잡아 두고 직접 한 번 돌린다 (전체 테스트가 붐빌 때 가짜 타이머보다 흔들리지 않는다)
    const minuteTicks: (() => void)[] = [];
    const realSetInterval = window.setInterval.bind(window);
    const spy = vi.spyOn(window, "setInterval").mockImplementation(((handler: TimerHandler, timeout?: number, ...rest: unknown[]) => {
      if (timeout === 60_000 && typeof handler === "function") minuteTicks.push(handler as () => void);
      return realSetInterval(handler, timeout, ...rest);
    }) as typeof window.setInterval);
    try {
      api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(12, 59) });
      renderPage();
      expect(await screen.findByRole("button", { name: "점심시간" })).toBeDisabled();
      await waitFor(() => expect(minuteTicks.length).toBeGreaterThan(0));
      act(() => minuteTicks[minuteTicks.length - 1]());
      expect(await screen.findByRole("button", { name: "출근" })).toBeEnabled();
      expect(screen.queryByRole("button", { name: "점심시간" })).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it("주말에는 점심시간에도 출근 버튼이 그대로다", async () => {
    api.fetchTodayAttendance.mockResolvedValue({ ...before, workday: false, now: at(12, 30) });
    renderPage();
    expect(await screen.findByRole("button", { name: "출근" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "점심시간" })).toBeNull();
  });

  it("근무일 18시 뒤에는 출근 버튼 대신 초과 근무 버튼이 있고, 누르면 초과 근무만 기록된다", async () => {
    // 19:00 에 누르면 서버가 출근 없이 초과 근무만 하는 기록을 만든다 (출근=퇴근=시작 시각)
    const overtimeOnly: AttendanceRecord = {
      ...working,
      clockIn: at(19, 0),
      clockOut: at(19, 0),
      status: "NORMAL",
      workedMinutes: 0,
      overtimeStart: at(19, 0),
      overtimeOnly: true,
    };
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(18, 30) });
    api.startOvertime.mockImplementation(() => {
      api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(19, 30), record: overtimeOnly });
      return Promise.resolve(overtimeOnly);
    });
    renderPage();

    expect(await screen.findByText("근무 시간 종료", { selector: "strong" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "출근" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "초과 근무" }));
    expect(api.startOvertime).toHaveBeenCalledTimes(1);
    expect(api.clockIn).not.toHaveBeenCalled();

    expect(await screen.findByText("초과 근무 중")).toBeInTheDocument();
    const card = screen.getByLabelText("오늘 근태");
    // 출근·퇴근 표시와 판정 배지는 없고, 초과 근무 종료 버튼만 있다
    expect(within(card).queryByText("출근")).toBeNull();
    expect(within(card).queryByText("퇴근")).toBeNull();
    expect(within(card).queryByText("19:00")).toBeNull();
    expect(within(card).queryByText("정상")).toBeNull();
    expect(within(card).getByRole("button", { name: "초과 근무 종료" })).toBeInTheDocument();
  });

  it("주말에는 18시 뒤에도 출근 버튼이 그대로다", async () => {
    api.fetchTodayAttendance.mockResolvedValue({ ...before, now: at(20, 0), workday: false });
    renderPage();
    expect(await screen.findByRole("button", { name: "출근" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "초과 근무" })).toBeNull();
  });

  it("초과 근무만 한 날은 표에서 출근·퇴근 없이 초과 근무로 보인다", async () => {
    const overtimeOnly: AttendanceRecord = {
      ...working,
      clockIn: at(19, 0),
      clockOut: at(19, 0),
      status: "NORMAL",
      workedMinutes: 0,
      overtimeStart: at(19, 0),
      overtimeEnd: at(21, 30),
      overtimeMinutes: 150,
      overtimeOnly: true,
    };
    api.fetchMonthlyAttendance.mockResolvedValue({ ...emptyMonth, records: [overtimeOnly] });
    renderPage();
    const table = await screen.findByRole("table");
    const row = within(table).getByTitle("초과 근무").closest("tr")!;
    expect(within(row).getByTitle("초과 근무")).toHaveTextContent("2시간 30분");
    expect(within(row).getByText("초과 근무", { selector: "span:not([title])" })).toBeInTheDocument();
    expect(within(row).queryByText("19:00")).toBeNull();
    expect(within(row).queryByText("정상")).toBeNull();
  });

  it("출근이 거절되면 서버 메시지를 보여준다", async () => {
    const { ApiError } = await import("../../api/client");
    api.clockIn.mockRejectedValue(new ApiError("오늘은 이미 출근했습니다.", 400));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "출근" }));
    expect(await screen.findByText("오늘은 이미 출근했습니다.")).toBeInTheDocument();
  });
});
