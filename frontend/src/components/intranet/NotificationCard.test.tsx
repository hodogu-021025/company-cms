import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] } as { userId: number; username: string; roles: string[] } | null }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));
vi.mock("../LogoLoader", () => ({ LogoLoader: ({ label }: { label: string }) => <div role="status" aria-label={label} /> }));

const api = vi.hoisted(() => ({
  fetchLeaveApprovals: vi.fn(),
  // 기본은 진행 중 신청 없음 (clearAllMocks 뒤에도 구현은 남는다)
  fetchMyPendingLeaves: vi.fn(() => Promise.resolve([] as unknown[])),
  fetchNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  markNoticeRead: vi.fn(),
}));
vi.mock("../../api/leaves", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/leaves")>();
  return { ...actual, fetchLeaveApprovals: api.fetchLeaveApprovals, fetchMyPendingLeaves: api.fetchMyPendingLeaves };
});
const careersApi = vi.hoisted(() => ({ fetchPendingSummary: vi.fn(() => Promise.resolve({ count: 0, latestApplicantName: null, latestPostingTitle: null } as unknown)) }));
vi.mock("../../api/careers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/careers")>();
  return { ...actual, fetchPendingSummary: careersApi.fetchPendingSummary };
});
const attendanceApi = vi.hoisted(() => ({ fetchCorrectionApprovals: vi.fn(() => Promise.resolve([] as unknown[])) }));
vi.mock("../../api/attendance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/attendance")>();
  return { ...actual, fetchCorrectionApprovals: attendanceApi.fetchCorrectionApprovals };
});
// 카드는 요약 API 하나(/intranet/notifications/summary)만 부른다. 테스트는 서버가 하는 대로 흉내 낸다:
// 결정함·채용 요약은 팀장·관리자에게만 채우고, 부가 정보(내 휴가 현황·채용 요약·정정 결정함)는 못 읽어도 나머지는 보낸다
// 결재할 차례인 결재 문서 수 (서버는 팀장·관리자에게만 센다)
const approvalPending = vi.hoisted(() => ({ value: 0 }));
const fetchAlertSummary = vi.hoisted(() =>
  vi.fn(async () => {
    const canDecide = !!auth.user && (auth.user.roles.includes("ROLE_MANAGER") || auth.user.roles.includes("ROLE_ADMIN"));
    const notifications = await api.fetchNotifications();
    return {
      notifications,
      leaveApprovals: canDecide ? await api.fetchLeaveApprovals() : [],
      myPendingLeaves: await api.fetchMyPendingLeaves().catch(() => []),
      careerPending: canDecide ? await careersApi.fetchPendingSummary().catch(() => null) : null,
      correctionApprovals: canDecide ? await attendanceApi.fetchCorrectionApprovals().catch(() => []) : [],
      approvalPending: canDecide ? approvalPending.value : 0,
    };
  }),
);
vi.mock("../../api/notifications", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/notifications")>();
  return { ...actual, fetchAlertSummary, fetchNotifications: api.fetchNotifications, markNotificationRead: api.markNotificationRead, markAllNotificationsRead: api.markAllNotificationsRead, markNoticeRead: api.markNoticeRead };
});

vi.mock("../../lib/intranetStream", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/intranetStream")>();
  const { fakeStream } = await import("../../test/fakeIntranetStream");
  return { ...actual, intranetStream: fakeStream };
});

import { resetFakeStream, setFakeStreamStatus } from "../../test/fakeIntranetStream";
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

  it("팀장·관리자에게 검토를 기다리는 지원서가 있으면 채용 관리 알림이 뜨고 배지에 센다. 직원은 읽지 않는다", async () => {
    auth.user = { userId: 1, username: "lead", roles: ["ROLE_EMPLOYEE", "ROLE_MANAGER"] };
    api.fetchLeaveApprovals.mockResolvedValue([]);
    api.fetchNotifications.mockResolvedValue([]);
    careersApi.fetchPendingSummary.mockResolvedValue({ count: 2, latestApplicantName: "홍지원", latestPostingTitle: "백엔드 개발자 (Spring Boot)" });
    renderCard();
    const row = await screen.findByRole("link", { name: "검토 대기 지원서 2건 보기" });
    // 목록 전체가 아니라 건수 요약만 읽는다
    expect(careersApi.fetchPendingSummary).toHaveBeenCalled();
    expect(row).toHaveAttribute("href", "/intranet/careers");
    expect(row).toHaveTextContent("채용 관리 필요");
    expect(row).toHaveTextContent("홍지원 · 백엔드 개발자 (Spring Boot) 외 1건");
    expect(screen.getByLabelText("2건")).toBeInTheDocument();
  });

  it("팀장·관리자에게 결재할 문서가 있으면 결재함으로 가는 '결재 필요' 줄이 남고 배지에 센다", async () => {
    auth.user = { userId: 1, username: "lead", roles: ["ROLE_EMPLOYEE", "ROLE_MANAGER"] };
    api.fetchLeaveApprovals.mockResolvedValue([]);
    api.fetchNotifications.mockResolvedValue([]);
    careersApi.fetchPendingSummary.mockResolvedValue({ count: 0, latestApplicantName: null, latestPostingTitle: null });
    approvalPending.value = 2;
    try {
      renderCard();
      const row = await screen.findByRole("link", { name: "결재 대기 문서 2건 보기" });
      expect(row).toHaveAttribute("href", "/intranet/approval?box=PENDING");
      expect(row).toHaveTextContent("결재 필요");
      expect(screen.getByLabelText("2건")).toBeInTheDocument();
    } finally {
      approvalPending.value = 0;
    }
  });

  it("팀장·관리자에게 결정할 근태 정정 요청이 있으면 팀 근태로 가는 알림이 뜨고 배지에 센다", async () => {
    auth.user = { userId: 1, username: "lead", roles: ["ROLE_EMPLOYEE", "ROLE_MANAGER"] };
    api.fetchLeaveApprovals.mockResolvedValue([]);
    api.fetchNotifications.mockResolvedValue([]);
    careersApi.fetchPendingSummary.mockResolvedValue({ count: 0, latestApplicantName: null, latestPostingTitle: null });
    attendanceApi.fetchCorrectionApprovals.mockResolvedValueOnce([
      { id: 5, userId: 3, requesterName: "김직원", department: "개발팀", workDate: "2026-09-14", clockIn: "2026-09-14T09:00:00", clockOut: "2026-09-14T18:00:00", reason: "누락", status: "PENDING", deciderName: null, decidedAt: null, decisionNote: null, createdAt: "2026-09-15T09:00:00", before: null },
    ]);
    renderCard();
    const row = await screen.findByRole("link", { name: "김직원 근태 정정 요청 보기" });
    expect(row).toHaveAttribute("href", "/intranet/attendance/team");
    expect(row).toHaveTextContent("근태 정정 승인 필요");
    expect(row).toHaveTextContent("2026.09.14 출퇴근 정정");
    expect(screen.getByLabelText("1건")).toBeInTheDocument();
  });

  it("직원에게는 채용 알림을 읽지 않는다", async () => {
    auth.user = { userId: 2, username: "staff", roles: ["ROLE_EMPLOYEE"] };
    api.fetchNotifications.mockResolvedValue([]);
    renderCard();
    await screen.findByText("현재 알림이 없습니다.");
    expect(careersApi.fetchPendingSummary).not.toHaveBeenCalled();
  });

  it("다섯 건이 넘으면 나머지는 '외 N건 더 보기'로 묶는다", async () => {
    api.fetchNotifications.mockResolvedValue(Array.from({ length: 7 }, (_, i) => ({ ...approved, id: 100 + i })));
    renderCard();
    expect(await screen.findByRole("link", { name: "외 2건 더 보기 ›" })).toHaveAttribute("href", "/intranet/attendance/leave");
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });

  it("내가 낸 휴가 신청의 승인 현황을 보여주고, 빨간 배지에는 세지 않는다", async () => {
    api.fetchMyPendingLeaves.mockResolvedValue([{ ...pendingLeave, id: 21, requesterId: 1, requesterName: "나", step: "ADMIN", teamLeadName: "박팀장" }]);
    renderCard();
    const mine = await screen.findByRole("link", { name: "내 연차 신청 현황 보기" });
    expect(mine).toHaveAttribute("href", "/intranet/attendance/leave");
    expect(mine).toHaveTextContent("내 휴가 신청");
    expect(mine).toHaveTextContent("관리자 승인 대기");
    expect(mine).toHaveTextContent("연차 2일 · 2026-10-05 ~ 2026-10-06");
    expect(mine).toHaveTextContent("팀장 승인 완료 · 박팀장");
    expect(screen.queryByText("현재 알림이 없습니다.")).toBeNull();
    expect(screen.queryByLabelText(/건$/)).toBeNull();
  });

  it("팀장 승인 전이면 팀장 승인 대기로 보이고, 결과 알림이 함께 있으면 배지는 결과 알림만 센다", async () => {
    api.fetchMyPendingLeaves.mockResolvedValue([{ ...pendingLeave, id: 22, requesterId: 1, requesterName: "나" }]);
    api.fetchNotifications.mockResolvedValue([approved]);
    renderCard();
    const mine = await screen.findByRole("link", { name: "내 연차 신청 현황 보기" });
    expect(mine).toHaveTextContent("팀장 승인 대기");
    expect(mine).not.toHaveTextContent("팀장 승인 완료");
    expect(screen.getByLabelText("1건")).toBeInTheDocument();
    // 결과 알림이 먼저, 진행 현황이 그 뒤
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("휴가 최종 승인");
    expect(items[1]).toContainElement(mine);
  });

  it("승인 현황을 불러오지 못해도 다른 알림은 그대로 보인다", async () => {
    api.fetchMyPendingLeaves.mockRejectedValue(new Error("network"));
    api.fetchNotifications.mockResolvedValue([approved]);
    renderCard();
    expect(await screen.findByRole("button", { name: "휴가 최종 승인 알림 열기" })).toBeInTheDocument();
    expect(screen.queryByText("알림을 불러오지 못했습니다.")).toBeNull();
  });

  it("불러오지 못하면 그렇다고 알려준다", async () => {
    api.fetchNotifications.mockRejectedValue(new Error("network"));
    renderCard();
    expect(await screen.findByText("알림을 불러오지 못했습니다.")).toBeInTheDocument();
    expect(screen.queryByText("현재 알림이 없습니다.")).toBeNull();
  });
});

describe("NotificationCard 실시간 연결", () => {
  let visibility: ReturnType<typeof vi.spyOn> | null = null;
  beforeEach(() => {
    vi.clearAllMocks();
    resetFakeStream();
    auth.user = { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] };
    api.fetchNotifications.mockResolvedValue([]);
    vi.useFakeTimers();
    // 간격 읽기는 탭이 보일 때만 한다
    visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  });
  afterEach(() => {
    visibility?.mockRestore();
    visibility = null;
    vi.useRealTimers();
    resetFakeStream();
  });

  const tick = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });

  it("연결이 끊겨 있으면 30초마다, 붙어 있으면 20분마다만 다시 읽는다", async () => {
    renderCard();
    await tick(0);
    expect(api.fetchNotifications).toHaveBeenCalledTimes(1);
    await tick(30_000);
    expect(api.fetchNotifications).toHaveBeenCalledTimes(2);

    await act(async () => setFakeStreamStatus("open"));
    await tick(30_000);
    expect(api.fetchNotifications).toHaveBeenCalledTimes(2);
    await tick(1_170_000);
    expect(api.fetchNotifications).toHaveBeenCalledTimes(3);
  });

  it("연결돼 있어도 서버 신호가 흘려보낸 창 이벤트에는 바로 다시 읽는다", async () => {
    await act(async () => setFakeStreamStatus("open"));
    renderCard();
    await tick(0);
    expect(api.fetchNotifications).toHaveBeenCalledTimes(1);
    await act(async () => {
      window.dispatchEvent(new Event("leave-approvals-changed"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(api.fetchNotifications).toHaveBeenCalledTimes(2);
  });
});

// 공지 알림: 아직 열어 보지 않은 최근 공지(목록의 N 과 같은 기준). 저장된 알림이 아니라 id 가 없고 postId 로 구분한다
describe("NotificationCard 공지 알림", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] };
    api.fetchLeaveApprovals.mockResolvedValue([]);
    api.markNoticeRead.mockResolvedValue(undefined);
    api.markAllNotificationsRead.mockResolvedValue({ updated: 1 });
    api.fetchNotifications.mockResolvedValue([
      { id: null, postId: 77, type: "NOTICE", title: "새 공지", body: "[중요] 추석 연휴 근무 안내", link: "/board/77", createdAt: "2026-09-14T09:00:00" },
      { id: null, postId: 78, type: "NOTICE", title: "팀 공지 · 플랫폼개발팀", body: "팀 회식", link: "/board/78", createdAt: "2026-09-14T08:00:00" },
    ]);
  });

  it("새 공지와 팀 공지를 보여주고, 누르면 그 공지를 읽음 처리하며 공지 상세로 간다", async () => {
    renderCard();
    expect(await screen.findByText("새 공지")).toBeInTheDocument();
    expect(screen.getByText("[중요] 추석 연휴 근무 안내")).toBeInTheDocument();
    expect(screen.getByText("팀 공지 · 플랫폼개발팀")).toBeInTheDocument();
    expect(screen.getByLabelText("2건")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "새 공지 알림 열기" }));
    expect(api.markNoticeRead).toHaveBeenCalledWith(77);
    expect(api.markNotificationRead).not.toHaveBeenCalled();
    expect(screen.getByTestId("where")).toHaveTextContent("/board/77");
    expect(screen.queryByText("[중요] 추석 연휴 근무 안내")).toBeNull();
    expect(screen.getByLabelText("1건")).toBeInTheDocument();
  });

  it("모두 읽음은 공지 알림도 함께 비운다", async () => {
    renderCard();
    await screen.findByText("새 공지");
    await userEvent.click(screen.getByRole("button", { name: "모두 읽음" }));
    expect(api.markAllNotificationsRead).toHaveBeenCalled();
    expect(await screen.findByText("현재 알림이 없습니다.")).toBeInTheDocument();
  });
});
