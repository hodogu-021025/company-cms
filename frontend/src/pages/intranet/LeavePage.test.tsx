import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LeaveBalance, LeaveRequest } from "../../api/leaves";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));

const api = vi.hoisted(() => ({
  fetchLeaveBalance: vi.fn(),
  fetchMyLeaves: vi.fn(),
  requestLeave: vi.fn(),
  cancelLeave: vi.fn(),
}));
vi.mock("../../api/leaves", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/leaves")>();
  return { ...actual, ...api };
});

import { LeavePage } from "./LeavePage";

const balance: LeaveBalance = { year: 2026, granted: 15, used: 2, pending: 1, pendingCount: 1, approvedCount: 2, remaining: 12 };
const pending: LeaveRequest = {
  id: 1, requesterId: 1, requesterName: "나", department: "개발팀", type: "ANNUAL", startDate: "2026-10-05", endDate: "2026-10-06", days: 2,
  reason: "가족 행사", status: "PENDING", step: "TEAM_LEAD", teamLeadName: null, teamLeadDecidedAt: null, teamLeadNote: null,
  adminName: null, adminDecidedAt: null, adminNote: null, createdAt: "2026-09-14T10:00:00", cancelable: true,
};
const rejected: LeaveRequest = {
  ...pending, id: 2, type: "HALF_AM", startDate: "2026-09-20", endDate: "2026-09-20", days: 0.5, reason: null, status: "REJECTED", step: "DONE",
  teamLeadName: "박팀장", teamLeadDecidedAt: "2026-09-14T11:00:00", teamLeadNote: "그날 발표", cancelable: false,
};
const page = (content: LeaveRequest[]) => ({ content, page: 0, size: 10, totalElements: content.length, totalPages: 1 });

function renderPage() {
  return render(
    <MemoryRouter>
      <LeavePage />
    </MemoryRouter>,
  );
}

describe("LeavePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchLeaveBalance.mockResolvedValue(balance);
    api.fetchMyLeaves.mockResolvedValue(page([pending, rejected]));
  });

  it("잔여 연차와 내 신청 목록(상태·결정 내역)을 보여준다", async () => {
    renderPage();
    expect(await screen.findByLabelText("남은 연차 12일")).toBeInTheDocument();
    expect(screen.getByText("1건")).toBeInTheDocument(); // 승인 대기는 건수
    expect(screen.getByText("2건")).toBeInTheDocument(); // 승인 건수
    expect(screen.getByText("연차 · 2026-10-05 ~ 2026-10-06")).toBeInTheDocument();
    expect(screen.getByText("팀장 승인 대기")).toBeInTheDocument();
    expect(screen.getByText("반차(오전) · 2026-09-20")).toBeInTheDocument();
    expect(screen.getByText("반려")).toBeInTheDocument();
    expect(screen.getByText(/팀장 박팀장 · 2026-09-14 11:00 · 그날 발표/)).toBeInTheDocument();
    // 진행 중인 것만 취소할 수 있다
    expect(screen.getByRole("button", { name: "2026-10-05 ~ 2026-10-06 연차 취소" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /2026-09-20 반차\(오전\) 취소/ })).toBeNull();
  });

  it("연차를 신청하면 API 로 보내고 목록과 잔여를 다시 읽는다. 반차는 종료일 칸이 없다", async () => {
    api.requestLeave.mockResolvedValue({ ...pending, id: 3 });
    renderPage();
    await screen.findByLabelText("남은 연차 12일");
    const form = screen.getByRole("form", { name: "휴가 신청" });
    await userEvent.type(within(form).getByLabelText("시작일"), "2026-11-02");
    await userEvent.type(within(form).getByLabelText("종료일"), "2026-11-03");
    await userEvent.type(within(form).getByLabelText("사유"), "여행");
    await userEvent.click(within(form).getByRole("button", { name: "신청" }));
    expect(api.requestLeave).toHaveBeenCalledWith({ type: "ANNUAL", startDate: "2026-11-02", endDate: "2026-11-03", reason: "여행" });
    await waitFor(() => expect(api.fetchMyLeaves).toHaveBeenCalledTimes(2));
    expect(api.fetchLeaveBalance).toHaveBeenCalledTimes(2);

    await userEvent.click(within(form).getByRole("combobox", { name: "휴가 종류" }));
    await userEvent.click(screen.getByRole("option", { name: "반차(오후)" }));
    expect(within(form).queryByLabelText("종료일")).toBeNull();
    expect(within(form).getByLabelText("날짜")).toBeInTheDocument();
  });

  it("신청이 거절되면 서버 메시지를 보여준다", async () => {
    const { ApiError } = await import("../../api/client");
    api.requestLeave.mockRejectedValue(new ApiError("남은 연차가 부족합니다. (남은 연차 12일)", 400));
    renderPage();
    await screen.findByLabelText("남은 연차 12일");
    const form = screen.getByRole("form", { name: "휴가 신청" });
    await userEvent.type(within(form).getByLabelText("시작일"), "2026-11-02");
    // 사유가 없으면 신청 버튼이 잠긴다
    expect(within(form).getByRole("button", { name: "신청" })).toBeDisabled();
    await userEvent.type(within(form).getByLabelText("사유"), "여행");
    await userEvent.click(within(form).getByRole("button", { name: "신청" }));
    expect(await screen.findByText("남은 연차가 부족합니다. (남은 연차 12일)")).toBeInTheDocument();
  });

  it("잔여를 못 불러와도 신청 폼과 목록은 쓸 수 있고, 다시 시도할 수 있다", async () => {
    api.fetchLeaveBalance.mockRejectedValueOnce(new Error("network"));
    renderPage();
    expect(await screen.findByText("연차 잔여를 불러오지 못했습니다.")).toBeInTheDocument();
    expect(screen.getByRole("form", { name: "휴가 신청" })).toBeInTheDocument();
    expect(await screen.findByText("연차 · 2026-10-05 ~ 2026-10-06")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByLabelText("남은 연차 12일")).toBeInTheDocument();
  });

  it("차감 미리보기: 병가는 연차에서 빠지지 않고, 주말 반차는 신청할 수 없고, 잔여보다 많으면 알려준다", async () => {
    renderPage();
    await screen.findByLabelText("남은 연차 12일");
    const form = screen.getByRole("form", { name: "휴가 신청" });
    await userEvent.type(within(form).getByLabelText("사유"), "사유");

    // 2026-11-02(월)~11-20(금): 15일 > 잔여 12일
    await userEvent.type(within(form).getByLabelText("시작일"), "2026-11-02");
    await userEvent.type(within(form).getByLabelText("종료일"), "2026-11-20");
    expect(within(form).getByText("차감 15일 · 주말과 공휴일은 빠집니다")).toBeInTheDocument();
    expect(within(form).getByText("2026년 남은 연차(12일)보다 많습니다.")).toBeInTheDocument();

    await userEvent.click(within(form).getByRole("combobox", { name: "휴가 종류" }));
    await userEvent.click(screen.getByRole("option", { name: "병가" }));
    expect(within(form).getByText("병가 15일 · 연차에서 빠지지 않습니다")).toBeInTheDocument();
    expect(within(form).queryByText(/남은 연차\(12일\)보다 많습니다/)).toBeNull();

    // 2026-11-07 토요일 반차
    await userEvent.click(within(form).getByRole("combobox", { name: "휴가 종류" }));
    await userEvent.click(screen.getByRole("option", { name: "반차(오전)" }));
    const date = within(form).getByLabelText("날짜");
    await userEvent.clear(date);
    await userEvent.type(date, "2026-11-07");
    expect(within(form).getByText("주말·공휴일에는 반차를 신청할 수 없습니다.")).toBeInTheDocument();
    expect(within(form).getByRole("button", { name: "신청" })).toBeDisabled();
  });

  it("연말을 걸친 휴가는 해마다 나눠 보여 주고 다음 해 잔여도 받아 비교한다", async () => {
    api.fetchLeaveBalance.mockImplementation((year?: number) =>
      Promise.resolve(year === 2027 ? { ...balance, year: 2027, remaining: 1 } : balance),
    );
    renderPage();
    await screen.findByLabelText("남은 연차 12일");
    const form = screen.getByRole("form", { name: "휴가 신청" });
    // 2026-12-28(월)~2027-01-05(화): 2026년 12/28~31 4일(성탄절은 앞), 2027년 1/4~5 2일 (1/1 신정)
    await userEvent.type(within(form).getByLabelText("시작일"), "2026-12-28");
    await userEvent.type(within(form).getByLabelText("종료일"), "2027-01-05");
    expect(await within(form).findByText(/차감 \d+일 \(2026년 \d+일 · 2027년 \d+일\)/)).toBeInTheDocument();
    expect(api.fetchLeaveBalance).toHaveBeenCalledWith(2027);
    expect(await within(form).findByText("2027년 남은 연차(1일)보다 많습니다.")).toBeInTheDocument();
  });

  it("취소는 확인을 거쳐 API 를 부르고 다시 읽는다", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    api.cancelLeave.mockResolvedValue({ ...pending, status: "CANCELED", step: "DONE", cancelable: false });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "2026-10-05 ~ 2026-10-06 연차 취소" }));
    expect(confirmSpy).toHaveBeenCalled();
    expect(api.cancelLeave).toHaveBeenCalledWith(1);
    await waitFor(() => expect(api.fetchMyLeaves).toHaveBeenCalledTimes(2));
    confirmSpy.mockRestore();
  });
});
