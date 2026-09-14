import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] } as { userId: number; username: string; roles: string[] } | null }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));

const api = vi.hoisted(() => ({
  fetchLeaveApprovals: vi.fn(),
  fetchNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}));
vi.mock("../../api/leaves", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/leaves")>();
  return { ...actual, fetchLeaveApprovals: api.fetchLeaveApprovals };
});
vi.mock("../../api/notifications", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/notifications")>();
  return { ...actual, fetchNotifications: api.fetchNotifications, markNotificationRead: api.markNotificationRead, markAllNotificationsRead: api.markAllNotificationsRead };
});

import { NotificationCard } from "./NotificationCard";

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderCard() {
  return render(
    <MemoryRouter initialEntries={["/intranet"]}>
      <NotificationCard />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

const pendingLeave = {
  id: 7, requesterId: 3, requesterName: "김직원", department: "개발팀", type: "ANNUAL", startDate: "2026-10-05", endDate: "2026-10-06", days: 2, reason: "가족 행사",
  status: "PENDING", step: "TEAM_LEAD", teamLeadName: null, teamLeadDecidedAt: null, teamLeadNote: null, adminName: null, adminDecidedAt: null, adminNote: null,
  createdAt: "2026-09-14T10:00:00", cancelable: true,
};

const approved = { id: 11, type: "LEAVE_APPROVED", title: "휴가 최종 승인", body: "연차 2일 · 2026-10-05 ~ 2026-10-06", link: "/intranet/attendance/leave", createdAt: "2026-09-14T09:05:00" };
const rejected = { id: 12, type: "LEAVE_REJECTED", title: "휴가 반려", body: "반차(오전) 0.5일 · 2026-10-09\n사유: 마감 주간", link: "/intranet/attendance/leave", createdAt: "2026-09-14T11:30:00" };

describe("NotificationCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] };
    api.fetchLeaveApprovals.mockResolvedValue([]);
    api.fetchNotifications.mockResolvedValue([]);
    api.markNotificationRead.mockResolvedValue(undefined);
    api.markAllNotificationsRead.mockResolvedValue({ updated: 2 });
  });

  it("알림이 없으면 '현재 알림이 없습니다.'를 보여주고, 직원은 승인함을 읽지 않는다", async () => {
    renderCard();
    expect(await screen.findByText("현재 알림이 없습니다.")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "알림" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/건$/)).toBeNull();
    expect(screen.queryByRole("button", { name: "모두 읽음" })).toBeNull();
    expect(api.fetchNotifications).toHaveBeenCalledTimes(1);
    expect(api.fetchLeaveApprovals).not.toHaveBeenCalled();
  });

  it("휴가 승인·반려 알림을 보여주고, 누르면 읽음 처리하며 내 휴가 화면으로 간다", async () => {
    api.fetchNotifications.mockResolvedValue([rejected, approved]);
    renderCard();
    const item = await screen.findByRole("button", { name: "휴가 반려 알림 열기" });
    expect(item).toHaveTextContent("사유: 마감 주간");
    expect(item).toHaveTextContent("2026-09-14 11:30");
    expect(screen.getByRole("button", { name: "휴가 최종 승인 알림 열기" })).toBeInTheDocument();
    expect(screen.getByLabelText("2건")).toBeInTheDocument();

    await userEvent.click(item);
    expect(api.markNotificationRead).toHaveBeenCalledWith(12);
    expect(screen.getByTestId("where")).toHaveTextContent("/intranet/attendance/leave");
    expect(screen.queryByRole("button", { name: "휴가 반려 알림 열기" })).toBeNull();
    expect(screen.getByLabelText("1건")).toBeInTheDocument();
  });

  it("모두 읽음을 누르면 한 번에 비우고 '현재 알림이 없습니다.'로 바뀐다", async () => {
    api.fetchNotifications.mockResolvedValue([rejected, approved]);
    renderCard();
    await userEvent.click(await screen.findByRole("button", { name: "모두 읽음" }));
    expect(api.markAllNotificationsRead).toHaveBeenCalledTimes(1);
    expect(screen.getByText("현재 알림이 없습니다.")).toBeInTheDocument();
  });

  it("팀장·관리자에게는 결정할 휴가 신청이 먼저, 내 알림이 그 뒤에 함께 보인다", async () => {
    auth.user = { userId: 1, username: "lead", roles: ["ROLE_EMPLOYEE", "ROLE_MANAGER"] };
    api.fetchLeaveApprovals.mockResolvedValue([pendingLeave]);
    api.fetchNotifications.mockResolvedValue([approved]);
    renderCard();
    const approval = await screen.findByRole("link", { name: "김직원 연차 신청 보기" });
    expect(approval).toHaveAttribute("href", "/intranet/attendance/approvals");
    expect(approval).toHaveTextContent("휴가 승인 필요");
    expect(approval).toHaveTextContent("1차 승인");
    expect(approval).toHaveTextContent("연차 2일 · 2026-10-05 ~ 2026-10-06");
    expect(screen.getByLabelText("2건")).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toContainElement(approval);
    expect(items[1]).toHaveTextContent("휴가 최종 승인");
  });

  it("다섯 건이 넘으면 나머지는 '외 N건 더 보기'로 묶는다", async () => {
    api.fetchNotifications.mockResolvedValue(Array.from({ length: 7 }, (_, i) => ({ ...approved, id: 100 + i })));
    renderCard();
    expect(await screen.findByRole("link", { name: "외 2건 더 보기 ›" })).toHaveAttribute("href", "/intranet/attendance/leave");
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });

  it("불러오지 못하면 그렇다고 알려준다", async () => {
    api.fetchNotifications.mockRejectedValue(new Error("network"));
    renderCard();
    expect(await screen.findByText("알림을 불러오지 못했습니다.")).toBeInTheDocument();
    expect(screen.queryByText("현재 알림이 없습니다.")).toBeNull();
  });
});
