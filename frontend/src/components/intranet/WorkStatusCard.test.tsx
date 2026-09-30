import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AttendanceRecord, TodayAttendance } from "../../api/attendance";

// 로고 로딩 표시는 테마 컨텍스트가 필요하다. 여기서는 상태 표시로만 흉내 낸다
vi.mock("../LogoLoader", () => ({ LogoLoader: ({ label }: { label: string }) => <div role="status" aria-label={label} /> }));

const api = vi.hoisted(() => ({ fetchTodayAttendance: vi.fn() }));
vi.mock("../../api/attendance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/attendance")>();
  return { ...actual, fetchTodayAttendance: api.fetchTodayAttendance };
});

vi.mock("../../lib/intranetStream", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/intranetStream")>();
  const { fakeStream } = await import("../../test/fakeIntranetStream");
  return { ...actual, intranetStream: fakeStream };
});

import { useNavigate } from "react-router-dom";
import { clearHolidays, primeHolidays } from "../../api/holidays";
import { ATTENDANCE_CHANGED_EVENT } from "../../lib/intranetStream";
import { resetFakeStream, setFakeStreamStatus } from "../../test/fakeIntranetStream";
import { resetTodayAttendanceCache } from "./attendanceCache";
import { WorkStatusCard } from "./WorkStatusCard";

function GoTo({ path }: { path: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(path)}>
      이동
    </button>
  );
}

const day = "2026-09-17";
const at = (h: number, m: number) => `${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`;
const base: TodayAttendance = { date: day, now: at(8, 50), workday: true, record: null, workStart: "09:00", workEnd: "18:00", lunchStart: "12:00", lunchEnd: "13:00", lateAllowanceMinutes: 10 };
const working: AttendanceRecord = { id: 1, workDate: day, clockIn: at(9, 0), clockOut: null, status: "NORMAL", workedMinutes: null, overtimeStart: null, overtimeEnd: null, overtimeMinutes: 0, overtimeOnly: false };

function renderCard() {
  return render(
    <MemoryRouter initialEntries={["/intranet"]}>
      <WorkStatusCard />
    </MemoryRouter>,
  );
}

const card = () => screen.getByRole("complementary", { name: "오늘 근무" });

describe("WorkStatusCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearHolidays();
    resetFakeStream();
    resetTodayAttendanceCache();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("출근 전이면 시작 시각을 보여주고, 근태 화면으로 이어진다", async () => {
    api.fetchTodayAttendance.mockResolvedValue(base);
    renderCard();
    expect(await screen.findByText("출근 전")).toBeInTheDocument();
    expect(screen.getByText("09:00 시작")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "근태 ›" })).toHaveAttribute("href", "/intranet/attendance");
    // 출퇴근 버튼은 두지 않는다
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("근무 중이면 점심시간을 뺀 근무 시간이 1분마다 올라간다", async () => {
    vi.useFakeTimers();
    // 09:00 출근, 지금 14:00 → 5시간에서 점심 1시간을 뺀 4시간
    api.fetchTodayAttendance.mockResolvedValue({ ...base, now: at(14, 0), record: working });
    renderCard();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText("4시간 근무 중")).toBeInTheDocument();
    expect(screen.getByText("09:00 출근")).toBeInTheDocument();
    expect(screen.queryByText(/퇴근 예정/)).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByText("4시간 1분 근무 중")).toBeInTheDocument();
  });

  it("근무 중인데 점심시간이면 '점심시간'과 멈춘 근무 시간을 보여주고, 13:00 이 되면 다시 근무 중으로 돌아간다", async () => {
    vi.useFakeTimers();
    // 09:00 출근, 지금 12:59 → 점심 전 3시간에서 멈춰 있다
    api.fetchTodayAttendance.mockResolvedValue({ ...base, now: at(12, 59), record: working });
    renderCard();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText("점심시간")).toBeInTheDocument();
    expect(screen.getByText("09:00 출근 · 3시간 근무")).toBeInTheDocument();
    expect(screen.queryByText(/근무 중$/)).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByText("3시간 근무 중")).toBeInTheDocument();
    expect(screen.queryByText("점심시간")).toBeNull();
  });

  it("초과 근무 중이면 시작부터 센 시간을 주황 상태로 보여준다", async () => {
    const running: AttendanceRecord = { ...working, clockOut: at(18, 0), workedMinutes: 480, overtimeStart: at(18, 0) };
    api.fetchTodayAttendance.mockResolvedValue({ ...base, now: at(19, 30), record: running });
    renderCard();
    expect(await screen.findByText("1시간 30분 초과 근무 중")).toBeInTheDocument();
    expect(screen.getByText("18:00 시작")).toBeInTheDocument();
  });

  it("자정이 지나도 초과 근무 시간은 그 날 24:00 에서 멈춘다 (서버가 24:00 까지만 기록한다)", async () => {
    // 21:00 에 시작해 다음 날 01:00 에 화면을 본다 → 3시간에서 멈춘다
    const running: AttendanceRecord = { ...working, clockOut: at(18, 0), workedMinutes: 480, overtimeStart: at(21, 0) };
    api.fetchTodayAttendance.mockResolvedValue({ ...base, date: "2026-09-18", now: "2026-09-18T01:00:00", record: running });
    renderCard();
    expect(await screen.findByText("3시간 초과 근무 중")).toBeInTheDocument();
  });

  it("퇴근했으면 출근·퇴근 시각과 초과 근무를 한 줄로 보여준다", async () => {
    const done: AttendanceRecord = { ...working, clockIn: at(9, 12), clockOut: at(18, 0), status: "LATE", workedMinutes: 468, overtimeStart: at(18, 0), overtimeEnd: at(20, 30), overtimeMinutes: 150 };
    api.fetchTodayAttendance.mockResolvedValue({ ...base, now: at(21, 0), record: done });
    renderCard();
    expect(await screen.findByText("퇴근 완료")).toBeInTheDocument();
    expect(screen.getByText("09:12 출근 · 18:00 퇴근 · 초과 2시간 30분")).toBeInTheDocument();
  });

  it("출근 없이 초과 근무만 한 날은 초과 근무 시간과 구간만 보인다", async () => {
    const overtimeOnly: AttendanceRecord = { ...working, clockIn: at(19, 0), clockOut: at(19, 0), workedMinutes: 0, overtimeStart: at(19, 0), overtimeEnd: at(20, 0), overtimeMinutes: 60, overtimeOnly: true };
    api.fetchTodayAttendance.mockResolvedValue({ ...base, now: at(20, 5), record: overtimeOnly });
    renderCard();
    expect(await screen.findByText("초과 근무 1시간")).toBeInTheDocument();
    expect(screen.getByText("19:00~20:00")).toBeInTheDocument();
    expect(screen.queryByText(/출근/)).toBeNull();
  });

  it("근무일 18시가 지났는데 출근 전이면 근무 시간 종료로 보인다", async () => {
    api.fetchTodayAttendance.mockResolvedValue({ ...base, now: at(18, 30) });
    renderCard();
    expect(await screen.findByText("근무 시간 종료")).toBeInTheDocument();
  });

  it("쉬는 날은 공휴일 이름이나 주말로 보인다", async () => {
    primeHolidays([{ date: day, name: "테스트공휴일" }]);
    api.fetchTodayAttendance.mockResolvedValue({ ...base, workday: false });
    const view = renderCard();
    expect(await screen.findByText("테스트공휴일")).toBeInTheDocument();
    view.unmount();

    clearHolidays();
    renderCard();
    expect(await screen.findByText("주말")).toBeInTheDocument();
  });

  it("근태 실시간 신호가 오면 다시 읽어 바로 바뀐다", async () => {
    api.fetchTodayAttendance.mockResolvedValue(base);
    renderCard();
    await screen.findByText("출근 전");

    api.fetchTodayAttendance.mockResolvedValue({ ...base, now: at(9, 1), record: { ...working, clockIn: at(9, 1) } });
    window.dispatchEvent(new Event(ATTENDANCE_CHANGED_EVENT));
    expect(await screen.findByText("0분 근무 중")).toBeInTheDocument();
    expect(api.fetchTodayAttendance).toHaveBeenCalledTimes(2);
  });

  function renderWithNavigation() {
    api.fetchTodayAttendance.mockResolvedValue(base);
    return render(
      <MemoryRouter initialEntries={["/intranet"]}>
        <WorkStatusCard />
        <GoTo path="/intranet/schedule" />
      </MemoryRouter>,
    );
  }

  it("실시간 연결이 끊겨 있으면 화면을 옮길 때 다시 읽는다", async () => {
    renderWithNavigation();
    await screen.findByText("출근 전");
    expect(api.fetchTodayAttendance).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole("button", { name: "이동" }));
    await waitFor(() => expect(api.fetchTodayAttendance).toHaveBeenCalledTimes(2));
  });

  it("실시간 연결이 붙어 있으면 화면을 옮겨도 다시 읽지 않는다 (바뀌면 신호로 온다)", async () => {
    await act(async () => setFakeStreamStatus("open"));
    renderWithNavigation();
    await screen.findByText("출근 전");

    await userEvent.click(screen.getByRole("button", { name: "이동" }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(api.fetchTodayAttendance).toHaveBeenCalledTimes(1);
  });

  it("불러오지 못하면 그렇다고 알려준다", async () => {
    api.fetchTodayAttendance.mockRejectedValue(new Error("network"));
    renderCard();
    await waitFor(() => expect(card()).toHaveTextContent("근무 상태를 불러오지 못했습니다."));
  });
});
