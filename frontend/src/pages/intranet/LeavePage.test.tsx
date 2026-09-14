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
