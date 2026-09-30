import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Schedule } from "../../api/schedules";

vi.mock("../../components/Header", () => ({ Header: () => null }));
// LogoLoader 는 ThemeProvider 가 필요해 테스트에서는 비워 둔다
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));
const auth = vi.hoisted(() => ({ roles: ["ROLE_EMPLOYEE"] as string[] }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: { userId: 1, username: "me", roles: auth.roles }, loading: false }) }));

const api = vi.hoisted(() => ({
  fetchSchedules: vi.fn(),
  createSchedule: vi.fn(),
  updateSchedule: vi.fn(),
  deleteSchedule: vi.fn(),
}));
vi.mock("../../api/schedules", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/schedules")>();
  return { ...actual, ...api };
});

const leaveApi = vi.hoisted(() => ({ fetchLeaveCalendar: vi.fn() }));
vi.mock("../../api/leaves", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/leaves")>();
  return { ...actual, ...leaveApi };
});

import { clearHolidays, primeHolidays } from "../../api/holidays";
import { SchedulePage } from "./SchedulePage";

const existing: Schedule = {
  id: 7,
  date: "",
  startHour: 13,
  endHour: 15,
  type: "TEAM",
  title: "고객 미팅",
  description: null,
  // 다른 사람(id 2)의 팀 일정 — 그래서 시간표 블록에 작성자 이름이 붙는다 (관리자처럼 editable 은 true 로 둔다)
  ownerId: 2,
  ownerName: "김직원",
  editable: true,
};

describe("SchedulePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.roles = ["ROLE_EMPLOYEE"];
    clearHolidays();
    const today = new Date();
    existing.date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    api.fetchSchedules.mockResolvedValue([existing]);
    leaveApi.fetchLeaveCalendar.mockResolvedValue([]);
    api.createSchedule.mockResolvedValue({ ...existing, id: 8, title: "새 회의", startHour: 9, endHour: 10 });
  });

  it("휴가는 기간 내내 칸에 붙고, 승인 대기는 따로 표시된다", async () => {
    const day = (offset: number) => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    leaveApi.fetchLeaveCalendar.mockResolvedValue([
      { id: 1, userId: 2, userName: "김직원", type: "ANNUAL", status: "APPROVED", startDate: day(0), endDate: day(1), mine: false },
      { id: 2, userId: 1, userName: "나", type: "HALF_AM", status: "PENDING", startDate: day(0), endDate: day(0), mine: true },
    ]);

    render(<SchedulePage />);

    // 이틀짜리 휴가는 두 칸에 걸쳐 붙는다
    expect(await screen.findAllByTitle("김직원 연차")).toHaveLength(2);
    // 내 휴가는 이름 없이, 승인 전이면 대기로 보인다
    expect(screen.getByTitle("나 반차(오전) (승인 대기)")).toBeInTheDocument();
    const [from, to] = leaveApi.fetchLeaveCalendar.mock.calls[0];
    expect(from <= day(0) && day(0) <= to).toBe(true);
  });

  it("공휴일은 날짜 칸에 이름이 붙고, 그날을 열면 제목에도 나온다", async () => {
    // 공휴일은 서버에서 받는다. 테스트에서는 표를 직접 채운다
    primeHolidays([
      { date: "2026-09-24", name: "추석 연휴" },
      { date: "2026-09-25", name: "추석" },
      { date: "2026-09-26", name: "추석 연휴" },
    ]);
    // 달력은 오늘이 속한 달을 연다. 공휴일이 확실한 달로 고정한다 (2026년 9월: 추석 24~26일)
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 8, 15, 9, 0));
    try {
      render(<SchedulePage />);
      await waitFor(() => expect(api.fetchSchedules).toHaveBeenCalled());

      expect(screen.getByText("추석")).toBeInTheDocument();
      expect(screen.getAllByText("추석 연휴")).toHaveLength(2);

      await userEvent.click(screen.getByText("추석").closest("button")!);
      expect(screen.getByText("9월 25일 (금) · 추석")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("이번 달 달력을 그리고 기간으로 일정을 불러온다", async () => {
    render(<SchedulePage />);
    const now = new Date();
    expect(screen.getByRole("heading", { name: `${now.getFullYear()}년 ${now.getMonth() + 1}월` })).toBeInTheDocument();
    await waitFor(() => expect(api.fetchSchedules).toHaveBeenCalledTimes(1));
    const [from, to] = api.fetchSchedules.mock.calls[0];
    expect(from <= existing.date && existing.date <= to).toBe(true);
    // 달력 칸에 일정 칩이 보인다
    expect(await screen.findByText(/13시 고객 미팅/)).toBeInTheDocument();
  });

  it("날짜를 누르면 24개 시간 슬롯이 펼쳐지고, 두 번 눌러 범위를 잡은 뒤 폼에서 종류를 정해 저장한다", async () => {
    render(<SchedulePage />);
    await screen.findByText(/13시 고객 미팅/);

    // 오늘 날짜 칸 클릭 → 편집기 (상단에 종류 드롭다운은 없다)
    const todayCell = screen.getByText(/13시 고객 미팅/).closest("button")!;
    await userEvent.click(todayCell);
    expect(screen.queryByLabelText("종류")).toBeNull();
    expect(screen.getAllByRole("button", { name: /시에 일정 추가/ })).toHaveLength(24);

    // 9시(시작) → 11시(마지막) 두 번 클릭 → 폼이 09:00~12:00 으로 열리고, 폼의 종류 선택으로 개인일정을 고른다
    await userEvent.click(screen.getByRole("button", { name: "9시에 일정 추가" }));
    expect(screen.getByText(/09:00 시작 · 마지막 시간을 누르세요/)).toBeInTheDocument();
    expect(screen.queryByText("새 일정")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "11시까지 선택" }));
    const form = screen.getByText("새 일정").closest("form")!;
    expect(within(form).getByRole("combobox", { name: "시작 시간" })).toHaveTextContent("09:00");
    expect(within(form).getByRole("combobox", { name: "종료 시간" })).toHaveTextContent("12:00");

    // 폼이 열린 동안 고른 9~11시 칸(과 왼쪽 시간 칸)은 회색으로 남고, 그 밖은 아니다
    const picked = () => screen.getAllByRole("button", { name: /시에 일정 추가|시간 칸에서 일정 추가/ }).filter((b) => b.classList.contains("is-picking"));
    expect(picked().map((b) => b.getAttribute("aria-label"))).toEqual(["9시 시간 칸에서 일정 추가", "10시 시간 칸에서 일정 추가", "11시 시간 칸에서 일정 추가", "9시에 일정 추가", "10시에 일정 추가", "11시에 일정 추가"]);
    // 폼에서 종료 시간을 14:00 로 바꾸면 회색 범위도 9~13시로 늘어난다
    const pickEnd = async (label: string) => {
      await userEvent.click(within(form).getByRole("combobox", { name: "종료 시간" }));
      await userEvent.click(within(screen.getByRole("listbox", { name: "종료 시간" })).getByRole("option", { name: label }));
    };
    await pickEnd("14:00");
    expect(picked()).toHaveLength(10);
    await pickEnd("12:00");
    await userEvent.click(within(form).getByRole("combobox", { name: "일정 종류" }));
    // 회사일정은 관리자만 등록한다 (사원에게는 선택지가 없다)
    expect(within(screen.getByRole("listbox", { name: "일정 종류" })).getAllByRole("option").map((o) => o.textContent)).toEqual(["개인일정", "팀일정"]);
    await userEvent.click(screen.getByRole("option", { name: "개인일정" }));

    await userEvent.type(within(form).getByPlaceholderText("일정 제목"), "새 회의");
    await userEvent.click(within(form).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(api.createSchedule).toHaveBeenCalledTimes(1));
    expect(api.createSchedule.mock.calls[0][0]).toMatchObject({ date: existing.date, startHour: 9, endHour: 12, type: "PERSONAL", title: "새 회의" });
    // 저장 후 목록을 다시 불러온다
    await waitFor(() => expect(api.fetchSchedules).toHaveBeenCalledTimes(2));
    // 슬롯 24개를 훑고 드롭다운을 여러 번 여닫는 검사라 기본 5초로는 다른 파일과 함께 돌 때 모자란다
  }, 15000);

  it("새 일정 폼에서 시작 시간을 바꿔도 적던 제목·내용과 고른 종류가 그대로 남는다", async () => {
    render(<SchedulePage />);
    await screen.findByText(/13시 고객 미팅/);
    await userEvent.click(screen.getByText(/13시 고객 미팅/).closest("button")!);
    await userEvent.click(screen.getByRole("button", { name: "9시에 일정 추가" }));
    await userEvent.click(screen.getByRole("button", { name: "10시까지 선택" }));
    const form = () => screen.getByText("새 일정").closest("form")!;

    await userEvent.click(within(form()).getByRole("combobox", { name: "일정 종류" }));
    await userEvent.click(screen.getByRole("option", { name: "개인일정" }));
    await userEvent.type(within(form()).getByPlaceholderText("일정 제목"), "병원 진료");

    await userEvent.click(within(form()).getByRole("combobox", { name: "시작 시간" }));
    await userEvent.click(within(screen.getByRole("listbox", { name: "시작 시간" })).getByRole("option", { name: "10:00" }));

    expect(within(form()).getByRole("combobox", { name: "시작 시간" })).toHaveTextContent("10:00");
    expect(within(form()).getByPlaceholderText("일정 제목")).toHaveValue("병원 진료");
    expect(within(form()).getByRole("combobox", { name: "일정 종류" })).toHaveTextContent("개인일정");

    await userEvent.click(within(form()).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(api.createSchedule).toHaveBeenCalledTimes(1));
    expect(api.createSchedule.mock.calls[0][0]).toMatchObject({ startHour: 10, type: "PERSONAL", title: "병원 진료" });
  }, 15000);

  it("관리자는 회사일정을 고를 수 있고, 남의 팀일정을 고칠 때는 개인일정으로 바꿀 수 없다", async () => {
    auth.roles = ["ROLE_ADMIN"];
    render(<SchedulePage />);
    await screen.findByText(/13시 고객 미팅/);
    await userEvent.click(screen.getByText(/13시 고객 미팅/).closest("button")!);

    // 새 일정: 세 종류 모두
    await userEvent.click(screen.getByRole("button", { name: "9시에 일정 추가" }));
    await userEvent.click(screen.getByRole("button", { name: "9시까지 선택" }));
    let form = screen.getByText("새 일정").closest("form")!;
    await userEvent.click(within(form).getByRole("combobox", { name: "일정 종류" }));
    expect(within(screen.getByRole("listbox", { name: "일정 종류" })).getAllByRole("option").map((o) => o.textContent)).toEqual(["개인일정", "팀일정", "회사일정"]);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(form).getByRole("button", { name: "취소" }));

    // 김직원(id 2)의 팀일정을 열면 개인일정은 빠진다
    await userEvent.click(screen.getByRole("button", { name: /^고객 미팅/ }));
    form = screen.getByRole("button", { name: "저장" }).closest("form")!;
    await userEvent.click(within(form).getByRole("combobox", { name: "일정 종류" }));
    expect(within(screen.getByRole("listbox", { name: "일정 종류" })).getAllByRole("option").map((o) => o.textContent)).toEqual(["팀일정", "회사일정"]);
  }, 15000);

  it("날짜 칸은 화면 낭독기에 날짜와 일정 건수를 한 번에 알린다", async () => {
    render(<SchedulePage />);
    await screen.findByText(/13시 고객 미팅/);
    const today = new Date();
    const weekday = ["일", "월", "화", "수", "목", "금", "토"][today.getDay()];
    expect(screen.getByRole("button", { name: `${today.getMonth() + 1}월 ${today.getDate()}일 ${weekday}요일, 오늘, 일정 1건` })).toBeInTheDocument();
  });

  it("범위를 고르는 중에는 키보드로 칸을 옮겨도(포커스) 미리보기 범위가 따라온다", async () => {
    render(<SchedulePage />);
    await screen.findByText(/13시 고객 미팅/);
    await userEvent.click(screen.getByText(/13시 고객 미팅/).closest("button")!);
    await userEvent.click(screen.getByRole("button", { name: "9시에 일정 추가" }));
    fireEvent.focus(screen.getByRole("button", { name: "11시까지 선택" }));
    const picked = screen.getAllByRole("button", { name: /시까지 선택$/ }).filter((b) => b.classList.contains("is-picking"));
    expect(picked.map((b) => b.getAttribute("aria-label"))).toEqual(["9시까지 선택", "10시까지 선택", "11시까지 선택"]);
  });

  it("달을 옮기면 이전 달 일정을 비우고 새 달을 읽으며, 실패하면 이전 달 일정을 남기지 않는다", async () => {
    render(<SchedulePage />);
    await screen.findByText(/13시 고객 미팅/);
    let resolveNext: (list: Schedule[]) => void = () => {};
    api.fetchSchedules.mockImplementationOnce(() => new Promise<Schedule[]>((resolve) => (resolveNext = resolve)));
    await userEvent.click(screen.getByRole("button", { name: "다음 달" }));
    // 새 달을 받는 동안 이전 달 일정이 남아 있지 않다
    expect(screen.queryByText(/13시 고객 미팅/)).toBeNull();
    resolveNext([]);

    api.fetchSchedules.mockRejectedValueOnce(new Error("down"));
    await userEvent.click(screen.getByRole("button", { name: "이번 달" }));
    expect(await screen.findByText("일정을 불러오지 못했습니다.")).toBeInTheDocument();
    expect(screen.queryByText(/13시 고객 미팅/)).toBeNull();
  });

  it("종료를 시작보다 앞에 눌러도 범위가 뒤집혀 잡히고, 같은 칸을 두 번 누르면 1시간이다", async () => {
    render(<SchedulePage />);
    await screen.findByText(/13시 고객 미팅/);
    await userEvent.click(screen.getByText(/13시 고객 미팅/).closest("button")!);

    await userEvent.click(screen.getByRole("button", { name: "16시에 일정 추가" }));
    await userEvent.click(screen.getByRole("button", { name: "14시까지 선택" }));
    let form = screen.getByText("새 일정").closest("form")!;
    expect(within(form).getByRole("combobox", { name: "시작 시간" })).toHaveTextContent("14:00");
    expect(within(form).getByRole("combobox", { name: "종료 시간" })).toHaveTextContent("17:00");
    await userEvent.click(within(form).getByRole("button", { name: "취소" }));

    await userEvent.click(screen.getByRole("button", { name: "8시에 일정 추가" }));
    await userEvent.click(screen.getByRole("button", { name: "8시까지 선택" }));
    form = screen.getByText("새 일정").closest("form")!;
    expect(within(form).getByRole("combobox", { name: "시작 시간" })).toHaveTextContent("08:00");
    expect(within(form).getByRole("combobox", { name: "종료 시간" })).toHaveTextContent("09:00");
  });

  it("이미 일정이 있는 시간대도 왼쪽 시간 칸을 눌러 새 일정을 겹쳐 넣을 수 있다", async () => {
    render(<SchedulePage />);
    await screen.findByText(/13시 고객 미팅/);
    await userEvent.click(screen.getByText(/13시 고객 미팅/).closest("button")!);

    // 13~15시는 기존 일정 블록이 덮고 있지만 시간 칸(13:00, 14:00)은 눌린다
    await userEvent.click(screen.getByRole("button", { name: "13시 시간 칸에서 일정 추가" }));
    await userEvent.click(screen.getByRole("button", { name: "14시까지 선택 (시간 칸)" }));
    const form = screen.getByText("새 일정").closest("form")!;
    expect(within(form).getByRole("combobox", { name: "시작 시간" })).toHaveTextContent("13:00");
    expect(within(form).getByRole("combobox", { name: "종료 시간" })).toHaveTextContent("15:00");
  });

  it("내가 등록한 일정에는 작성자 이름을 붙이지 않는다", async () => {
    api.fetchSchedules.mockResolvedValue([{ ...existing, ownerId: 1, ownerName: "나" }]);
    render(<SchedulePage />);
    await screen.findByText(/13시 고객 미팅/);
    await userEvent.click(screen.getByText(/13시 고객 미팅/).closest("button")!);
    // 날짜 칸("13시 고객 미팅")이 아니라 시간표 블록(제목으로 시작)만 고른다
    const block = screen.getByRole("button", { name: /^고객 미팅/ });
    expect(block).toHaveAccessibleName(expect.not.stringContaining("나"));
    await userEvent.click(block);
    expect(screen.queryByText(/작성:/)).toBeNull();
  });

  it("열린 날짜를 다시 누르면 닫힘 애니메이션 뒤에 편집기가 사라진다", async () => {
    render(<SchedulePage />);
    await screen.findByText(/13시 고객 미팅/);
    const cell = screen.getByText(/13시 고객 미팅/).closest("button")!;
    await userEvent.click(cell);
    const editor = screen.getByRole("button", { name: "9시에 일정 추가" }).closest(".schedule-editor")!;
    expect(editor).not.toHaveClass("is-closing");

    await userEvent.click(cell);
    // 바로 사라지지 않고 닫히는 중으로 남아 있다가, 애니메이션이 끝나면 없어진다
    expect(editor).toHaveClass("is-closing");
    fireEvent.animationEnd(editor, { animationName: "schedule-editor-out" });
    await waitFor(() => expect(screen.queryByRole("button", { name: "9시에 일정 추가" })).toBeNull());
  });

  it("기존 일정을 누르면 수정 폼이 열리고 삭제할 수 있다", async () => {
    api.deleteSchedule.mockResolvedValue(undefined);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<SchedulePage />);
    await screen.findByText(/13시 고객 미팅/);
    await userEvent.click(screen.getByText(/13시 고객 미팅/).closest("button")!);

    await userEvent.click(screen.getByRole("button", { name: /고객 미팅.*김직원/ }));
    expect(screen.getByText("일정 수정")).toBeInTheDocument();
    expect(screen.getByText("작성: 김직원")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "삭제" }));
    await waitFor(() => expect(api.deleteSchedule).toHaveBeenCalledWith(7));
  });

  it("일정 블록 오른쪽의 × 로 폼을 열지 않고 바로 삭제한다 (확인을 거절하면 지우지 않는다)", async () => {
    api.deleteSchedule.mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<SchedulePage />);
    await screen.findByText(/13시 고객 미팅/);
    await userEvent.click(screen.getByText(/13시 고객 미팅/).closest("button")!);

    const remove = screen.getByRole("button", { name: '"고객 미팅" 일정 삭제' });
    await userEvent.click(remove);
    expect(confirm).toHaveBeenCalledWith('"고객 미팅" 일정을 삭제할까요?');
    expect(api.deleteSchedule).not.toHaveBeenCalled();
    expect(screen.queryByText("일정 수정")).toBeNull();

    confirm.mockReturnValue(true);
    await userEvent.click(remove);
    await waitFor(() => expect(api.deleteSchedule).toHaveBeenCalledWith(7));
    expect(screen.queryByText("일정 수정")).toBeNull();
  });
});
