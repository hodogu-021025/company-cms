import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] } as { userId: number; username: string; roles: string[] } | null }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));
vi.mock("../LogoLoader", () => ({ LogoLoader: ({ label }: { label: string }) => <div role="status" aria-label={label} /> }));

// 종 배지와 패널의 알림 카드가 같은 요약 API 를 부른다
const api = vi.hoisted(() => ({ fetchAlertSummary: vi.fn(), fetchSchedules: vi.fn(() => Promise.resolve([] as unknown[])) }));
vi.mock("../../api/notifications", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/notifications")>();
  return { ...actual, fetchAlertSummary: api.fetchAlertSummary };
});
vi.mock("../../api/schedules", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/schedules")>();
  return { ...actual, fetchSchedules: api.fetchSchedules };
});
vi.mock("../../api/holidays", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/holidays")>();
  return { ...actual, useHolidays: () => undefined, holidayName: () => null };
});
vi.mock("../../api/attendance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/attendance")>();
  return {
    ...actual,
    fetchTodayAttendance: () =>
      Promise.resolve({ date: "2026-10-08", now: "2026-10-08T08:50:00", workday: true, record: null, workStart: "09:00", workEnd: "18:00", lunchStart: "12:00", lunchEnd: "13:00", lateAllowanceMinutes: 10 }),
  };
});

import { resetLeftStackMedia } from "../../lib/leftStack";
import { IntranetAlertsBell } from "./IntranetAlertsBell";

function mockStackShown(matches: boolean) {
  const mq = { matches, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  window.matchMedia = vi.fn().mockReturnValue(mq) as unknown as typeof window.matchMedia;
  resetLeftStackMedia();
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <IntranetAlertsBell />
    </MemoryRouter>,
  );
}

const summary = {
  notifications: [
    { id: 1, postId: null, type: "APPROVAL_REQUESTED", title: "결재 요청", body: null, link: "/intranet/approval/3", createdAt: "2026-10-08T09:00:00" },
    { id: 2, postId: null, type: "CLOCK_OUT_AUTO_CLOSED", title: "자동 퇴근 처리", body: null, link: "/intranet/attendance", createdAt: "2026-10-08T09:10:00" },
  ],
  leaveApprovals: [],
  myPendingLeaves: [],
  careerPending: null,
  correctionApprovals: [],
  approvalPending: 0,
};

describe("IntranetAlertsBell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] };
    api.fetchAlertSummary.mockResolvedValue(summary);
  });
  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
    resetLeftStackMedia();
  });

  // 좁은 화면(왼쪽 카드 묶음이 숨겨짐)에서만 종이 보이고, 처리할 알림 수가 배지로 붙는다. 누르면 세 카드가 패널로 펼쳐진다
  it("좁은 화면에서는 머리글에 알림 종이 보이고, 누르면 오늘 근무·알림·오늘 할 일 카드가 펼쳐진다", async () => {
    mockStackShown(false);
    renderAt("/intranet");
    const bell = await screen.findByRole("button", { name: "알림 2건 열기" });
    expect(screen.queryByRole("region", { name: "알림과 오늘 할 일" })).toBeNull();

    await userEvent.click(bell);
    const panel = screen.getByRole("region", { name: "알림과 오늘 할 일" });
    expect(within(panel).getByRole("complementary", { name: "오늘 근무" })).toBeInTheDocument();
    expect(within(panel).getByRole("complementary", { name: "알림" })).toBeInTheDocument();
    expect(within(panel).getByRole("complementary", { name: "오늘 할 일" })).toBeInTheDocument();
    expect(await within(panel).findByText("결재 요청")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "알림 닫기" })).toHaveAttribute("aria-expanded", "true");

    // Esc 로 닫힌다
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("region", { name: "알림과 오늘 할 일" })).toBeNull());
  });

  it("넓은 화면(왼쪽 카드 묶음이 보임)과 공개 화면, 직원이 아닌 사용자에게는 그리지 않는다", () => {
    mockStackShown(true);
    const wide = renderAt("/intranet");
    expect(screen.queryByRole("button", { name: /알림/ })).toBeNull();
    wide.unmount();

    mockStackShown(false);
    const publicPage = renderAt("/pricing");
    expect(screen.queryByRole("button", { name: /알림/ })).toBeNull();
    publicPage.unmount();

    auth.user = { userId: 2, username: "customer", roles: ["ROLE_MEMBER"] };
    renderAt("/intranet");
    expect(screen.queryByRole("button", { name: /알림/ })).toBeNull();
    expect(api.fetchAlertSummary).not.toHaveBeenCalled();
  });
});
