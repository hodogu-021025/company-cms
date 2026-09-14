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

  it("팀장은 같은 부서 신청을 보고 1차 승인한다", async () => {
    api.approveLeave.mockResolvedValue({ ...item, step: "ADMIN" });
    api.fetchLeaveApprovals.mockResolvedValueOnce([item]).mockResolvedValue([]);
    render(<LeaveApprovalPage />);
    const card = await screen.findByLabelText("김직원 연차 신청");
    expect(within(card).getByText("연차 · 2026-10-05 ~ 2026-10-06 · 2일")).toBeInTheDocument();
    await userEvent.click(within(card).getByRole("button", { name: "1차 승인" }));
    expect(api.approveLeave).toHaveBeenCalledWith(7, null);
    expect(await screen.findByText("결정할 신청이 없습니다.")).toBeInTheDocument();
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
