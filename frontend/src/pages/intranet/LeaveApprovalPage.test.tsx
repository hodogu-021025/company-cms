import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LeaveRequest } from "../../api/leaves";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));

const auth = vi.hoisted(() => ({ roles: ["ROLE_EMPLOYEE", "ROLE_MANAGER"] as string[] }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: { userId: 9, username: "lead", roles: auth.roles }, loading: false }) }));

const api = vi.hoisted(() => ({
  fetchLeaveApprovals: vi.fn(),
  approveLeave: vi.fn(),
  rejectLeave: vi.fn(),
}));
vi.mock("../../api/leaves", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/leaves")>();
  return { ...actual, ...api };
});

import { LeaveApprovalPage } from "./LeaveApprovalPage";

const item: LeaveRequest = {
  id: 7, requesterId: 3, requesterName: "김직원", department: "개발팀", type: "ANNUAL", startDate: "2026-10-05", endDate: "2026-10-06", days: 2,
  reason: "가족 행사", status: "PENDING", step: "TEAM_LEAD", teamLeadName: null, teamLeadDecidedAt: null, teamLeadNote: null,
  adminName: null, adminDecidedAt: null, adminNote: null, createdAt: "2026-09-14T10:00:00", cancelable: true,
};

describe("LeaveApprovalPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.roles = ["ROLE_EMPLOYEE", "ROLE_MANAGER"];
    api.fetchLeaveApprovals.mockResolvedValue([item]);
  });

  it("팀장은 같은 부서 신청을 보고 한 번 더 확인한 뒤 1차 승인한다", async () => {
    api.approveLeave.mockResolvedValue({ ...item, step: "ADMIN" });
    api.fetchLeaveApprovals.mockResolvedValueOnce([item]).mockResolvedValue([]);
    render(<LeaveApprovalPage />);
    const card = await screen.findByLabelText("김직원 연차 신청");
    expect(within(card).getByText("연차 · 2026-10-05 ~ 2026-10-06 · 2일")).toBeInTheDocument();
    await userEvent.click(within(card).getByRole("button", { name: "1차 승인" }));
    // 버튼 한 번으로는 승인되지 않는다. 확인 단계에서 취소할 수 있다
    expect(api.approveLeave).not.toHaveBeenCalled();
    await userEvent.click(within(card).getByRole("button", { name: "취소" }));
    expect(within(card).queryByLabelText("승인 메모")).toBeNull();

    await userEvent.click(within(card).getByRole("button", { name: "1차 승인" }));
    await userEvent.click(within(card).getByRole("button", { name: "1차 승인 확정" }));
    expect(api.approveLeave).toHaveBeenCalledWith(7, null);
    expect(await screen.findByText("결정할 신청이 없습니다.")).toBeInTheDocument();
  });

  it("승인 메모를 적으면 함께 보낸다", async () => {
    api.approveLeave.mockResolvedValue({ ...item, step: "ADMIN" });
    render(<LeaveApprovalPage />);
    const card = await screen.findByLabelText("김직원 연차 신청");
    await userEvent.click(within(card).getByRole("button", { name: "1차 승인" }));
    await userEvent.type(within(card).getByLabelText("승인 메모"), "  잘 다녀오세요 ");
    await userEvent.click(within(card).getByRole("button", { name: "1차 승인 확정" }));
    expect(api.approveLeave).toHaveBeenCalledWith(7, "잘 다녀오세요");
  });

  it("결정이 실패하면 목록을 새로 읽고 이유를 보여준다", async () => {
    const { ApiError } = await import("../../api/client");
    api.approveLeave.mockRejectedValue(new ApiError("이미 처리된 신청입니다.", 400));
    api.fetchLeaveApprovals.mockResolvedValueOnce([item]).mockResolvedValue([]);
    render(<LeaveApprovalPage />);
    const card = await screen.findByLabelText("김직원 연차 신청");
    await userEvent.click(within(card).getByRole("button", { name: "1차 승인" }));
    await userEvent.click(within(card).getByRole("button", { name: "1차 승인 확정" }));
    expect(await screen.findByText("이미 처리된 신청입니다.")).toBeInTheDocument();
    expect(screen.getByText("결정할 신청이 없습니다.")).toBeInTheDocument();
    expect(api.fetchLeaveApprovals).toHaveBeenCalledTimes(2);
  });

  it("팀장이 아닌 관리자에게 보이는 팀장 단계 신청은 팀장이 없는 신청이라 바로 최종 승인한다", async () => {
    auth.roles = ["ROLE_ADMIN"];
    render(<LeaveApprovalPage />);
    const card = await screen.findByLabelText("김직원 연차 신청");
    expect(within(card).getByText("1차 승인할 팀장이 없어 관리자가 바로 결정합니다.")).toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: "1차 승인" })).toBeNull();
    expect(within(card).getByRole("button", { name: "최종 승인" })).toBeInTheDocument();
  });

  it("반려는 사유를 적어야 확정된다", async () => {
    api.rejectLeave.mockResolvedValue({ ...item, status: "REJECTED", step: "DONE" });
    render(<LeaveApprovalPage />);
    const card = await screen.findByLabelText("김직원 연차 신청");
    await userEvent.click(within(card).getByRole("button", { name: "반려" }));
    const confirm = within(card).getByRole("button", { name: "반려 확정" });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(card).getByLabelText("반려 사유"), "그날 발표가 있습니다");
    await userEvent.click(confirm);
    expect(api.rejectLeave).toHaveBeenCalledWith(7, "그날 발표가 있습니다");
    await waitFor(() => expect(api.fetchLeaveApprovals).toHaveBeenCalledTimes(2));
  });

  it("관리자 차례인 신청에는 최종 승인 버튼이 보이고, 팀장·관리자가 아니면 화면을 막는다", async () => {
    auth.roles = ["ROLE_ADMIN"];
    api.fetchLeaveApprovals.mockResolvedValue([{ ...item, step: "ADMIN", teamLeadName: "박팀장", teamLeadDecidedAt: "2026-09-14T11:00:00" }]);
    const { unmount } = render(<LeaveApprovalPage />);
    expect(await screen.findByRole("button", { name: "최종 승인" })).toBeInTheDocument();
    expect(screen.getByText(/팀장 박팀장 · 2026-09-14 11:00/)).toBeInTheDocument();
    unmount();

    auth.roles = ["ROLE_EMPLOYEE"];
    api.fetchLeaveApprovals.mockClear();
    render(<LeaveApprovalPage />);
    expect(screen.getByText("팀장 또는 관리자만 볼 수 있는 화면입니다.")).toBeInTheDocument();
    expect(api.fetchLeaveApprovals).not.toHaveBeenCalled();
  });
});
