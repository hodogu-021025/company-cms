import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SCHEDULES_CHANGED_EVENT, toDateKey } from "../../api/schedules";

const auth = vi.hoisted(() => ({ user: { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] } as { userId: number; username: string; roles: string[] } | null }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));
vi.mock("../LogoLoader", () => ({ LogoLoader: ({ label }: { label: string }) => <div role="status" aria-label={label} /> }));

const api = vi.hoisted(() => ({ fetchSchedules: vi.fn(), fetchLeaveApprovals: vi.fn(), fetchNotifications: vi.fn(), fetchMyPendingLeaves: vi.fn(() => Promise.resolve([] as unknown[])) }));
vi.mock("../../api/notifications", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/notifications")>();
  // 알림 카드는 요약 API 하나만 부른다. 서버처럼 결정함은 팀장·관리자에게만 채운다
  const fetchAlertSummary = async () => {
    const canDecide = !!auth.user && (auth.user.roles.includes("ROLE_MANAGER") || auth.user.roles.includes("ROLE_ADMIN"));
    const notifications = await api.fetchNotifications();
    return {
      notifications,
      leaveApprovals: canDecide ? await api.fetchLeaveApprovals() : [],
      myPendingLeaves: await api.fetchMyPendingLeaves().catch(() => []),
      careerPending: null,
      correctionApprovals: [],
    };
  };
  return { ...actual, fetchAlertSummary, fetchNotifications: api.fetchNotifications };
});
vi.mock("../../api/leaves", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/leaves")>();
  return { ...actual, fetchLeaveApprovals: api.fetchLeaveApprovals, fetchMyPendingLeaves: api.fetchMyPendingLeaves };
});
// 위에 붙는 "오늘 근무" 카드가 실제 서버를 부르지 않게 한다 (그 카드는 WorkStatusCard.test 에서 본다)
vi.mock("../../api/careers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/careers")>();
  return { ...actual, fetchPendingSummary: vi.fn(() => Promise.resolve({ count: 0, latestApplicantName: null, latestPostingTitle: null })) };
});
vi.mock("../../api/attendance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/attendance")>();
  return {
    ...actual,
    fetchTodayAttendance: () =>
      Promise.resolve({ date: "2026-09-17", now: "2026-09-17T08:50:00", workday: true, record: null, workStart: "09:00", workEnd: "18:00", lunchStart: "12:00", lunchEnd: "13:00", lateAllowanceMinutes: 10 }),
  };
});
vi.mock("../../api/schedules", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/schedules")>();
  return { ...actual, fetchSchedules: api.fetchSchedules };
});

import { resetLeftStackMedia } from "../../lib/leftStack";
import { TodayScheduleCard } from "./TodayScheduleCard";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <TodayScheduleCard />
    </MemoryRouter>,
  );
}

describe("TodayScheduleCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] };
    api.fetchLeaveApprovals.mockResolvedValue([]);
    api.fetchNotifications.mockResolvedValue([]);
    const today = toDateKey(new Date());
    api.fetchSchedules.mockResolvedValue([
      { id: 1, date: today, startHour: 9, endHour: 10, type: "TEAM", title: "스탠드업", description: null, ownerId: 2, ownerName: "박팀장", editable: false },
      { id: 2, date: today, startHour: 14, endHour: 16, type: "PERSONAL", title: "보고서 작성", description: "3분기 매출 정리해서 공유", ownerId: 1, ownerName: "나", editable: true },
    ]);
  });

  it("인트라넷 화면에서 오늘 일정을 시간순으로 카드에 보여준다", async () => {
    renderAt("/intranet");
    expect(await screen.findByText("스탠드업")).toBeInTheDocument();
    expect(screen.getByText("보고서 작성")).toBeInTheDocument();
    expect(screen.getByText("박팀장")).toBeInTheDocument(); // 남의 일정만 이름 표시
    expect(screen.queryByText("나")).toBeNull();
    const today = toDateKey(new Date());
    expect(api.fetchSchedules).toHaveBeenCalledWith(today, today);
    expect(screen.getByRole("link", { name: "일정표 ›" })).toHaveAttribute("href", "/intranet/schedule");
  });

  it("팀장·관리자에게 결정할 휴가 신청이 있으면 오늘 할 일 위의 알림 카드에 뜬다", async () => {
    auth.user = { userId: 1, username: "lead", roles: ["ROLE_EMPLOYEE", "ROLE_MANAGER"] };
    api.fetchLeaveApprovals.mockResolvedValue([
      { id: 7, requesterId: 3, requesterName: "김직원", department: "개발팀", type: "ANNUAL", startDate: "2026-10-05", endDate: "2026-10-06", days: 2, reason: "가족 행사", status: "PENDING", step: "TEAM_LEAD", teamLeadName: null, teamLeadDecidedAt: null, teamLeadNote: null, adminName: null, adminDecidedAt: null, adminNote: null, createdAt: "2026-09-14T10:00:00", cancelable: true },
    ]);
    renderAt("/intranet");
    const card = await screen.findByRole("complementary", { name: "알림" });
    expect(await screen.findByRole("link", { name: "김직원 연차 신청 보기" })).toBeInTheDocument();
    expect(card.querySelector("ul")).not.toBeNull();
    expect(screen.getByLabelText("1건")).toBeInTheDocument();
    const item = screen.getByRole("link", { name: "김직원 연차 신청 보기" });
    expect(item).toHaveAttribute("href", "/intranet/attendance/approvals");
    expect(item).toHaveTextContent("1차 승인");
    expect(item).toHaveTextContent("2026-10-05 ~ 2026-10-06");
    // 위에서부터 오늘 근무 → 알림 → 오늘 할 일. "휴가 승인함 열기" 링크는 없다
    const labels = screen.getAllByRole("complementary").map((a) => a.getAttribute("aria-label"));
    expect(labels).toEqual(["오늘 근무", "알림", "오늘 할 일"]);
    expect(screen.queryByRole("link", { name: /휴가 승인함 열기/ })).toBeNull();
  });

  it("알림이 없어도 알림 카드는 오늘 할 일 위에 늘 있고 '현재 알림이 없습니다.'라고 적는다", async () => {
    renderAt("/intranet");
    await screen.findByText("스탠드업");
    expect(await screen.findByText("현재 알림이 없습니다.")).toBeInTheDocument();
    const labels = screen.getAllByRole("complementary").map((a) => a.getAttribute("aria-label"));
    expect(labels).toEqual(["오늘 근무", "알림", "오늘 할 일"]);
    // 맨 위 오늘 근무 카드에 지금 상태가 보인다
    expect(await screen.findByText("출근 전")).toBeInTheDocument();
    expect(api.fetchLeaveApprovals).not.toHaveBeenCalled(); // 직원은 승인함을 아예 읽지 않는다
  });

  it("공개 사이트나 직원이 아닌 사용자에게는 그리지 않는다", () => {
    const { container, unmount } = renderAt("/");
    expect(container).toBeEmptyDOMElement();
    unmount();

    auth.user = { userId: 3, username: "member", roles: ["ROLE_MEMBER"] };
    const second = renderAt("/intranet");
    expect(second.container).toBeEmptyDOMElement();
    expect(api.fetchSchedules).not.toHaveBeenCalled();
    expect(api.fetchNotifications).not.toHaveBeenCalled();
  });

  it("일정을 누르면 세부 내용이 펼쳐지고 다시 누르면 접힌다", async () => {
    const user = (await import("@testing-library/user-event")).default;
    renderAt("/intranet");
    const item = (await screen.findByText("보고서 작성")).closest("button")!;
    expect(screen.queryByText("3분기 매출 정리해서 공유")).toBeNull();
    await user.click(item);
    expect(screen.getByText("3분기 매출 정리해서 공유")).toBeInTheDocument();
    expect(item).toHaveAttribute("aria-expanded", "true");
    // 한 번에 하나만 펼쳐진다. 내용이 없는 일정은 그렇다고 보여준다
    const other = screen.getByText("스탠드업").closest("button")!;
    await user.click(other);
    expect(screen.getByText("적힌 내용이 없습니다.")).toBeInTheDocument();
    expect(screen.queryByText("3분기 매출 정리해서 공유")).toBeNull();
    // 다시 누르면 접힌다
    await user.click(other);
    expect(screen.queryByText("적힌 내용이 없습니다.")).toBeNull();
    expect(other).toHaveAttribute("aria-expanded", "false");
  });

  it("오늘 일정이 없으면 그렇다고 알려준다", async () => {
    api.fetchSchedules.mockResolvedValue([]);
    renderAt("/board");
    expect(await screen.findByText("오늘 등록된 일정이 없습니다.")).toBeInTheDocument();
  });

  it("일정이 바뀌었다는 알림을 받으면 화면을 옮기지 않아도 바로 다시 읽는다", async () => {
    renderAt("/intranet/schedule");
    await screen.findByText("보고서 작성");
    expect(api.fetchSchedules).toHaveBeenCalledTimes(1);

    const today = toDateKey(new Date());
    api.fetchSchedules.mockResolvedValue([
      { id: 2, date: today, startHour: 14, endHour: 16, type: "PERSONAL", title: "보고서 제출", description: null, ownerId: 1, ownerName: "나", editable: true },
    ]);
    act(() => {
      window.dispatchEvent(new Event(SCHEDULES_CHANGED_EVENT));
    });
    expect(await screen.findByText("보고서 제출")).toBeInTheDocument();
    expect(screen.queryByText("보고서 작성")).toBeNull();
    expect(api.fetchSchedules).toHaveBeenCalledTimes(2);
  });
});

describe("TodayScheduleCard 좁은 화면", () => {
  it("1560px 미만이면 카드 묶음을 그리지 않고 서버도 부르지 않는다", async () => {
    // jsdom 에는 matchMedia 가 없어 직접 끼운다. 창이 넓어지면(change) 그때 그린다
    let listener: (() => void) | null = null;
    const mq = { matches: false, addEventListener: (_: string, cb: () => void) => (listener = cb), removeEventListener: () => {} };
    window.matchMedia = vi.fn().mockReturnValue(mq) as unknown as typeof window.matchMedia;
    resetLeftStackMedia();
    try {
      auth.user = { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] };
      api.fetchSchedules.mockResolvedValue([]);
      api.fetchNotifications.mockResolvedValue([]);
      const { container } = renderAt("/intranet");
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(container.querySelector(".today-stack")).toBeNull();
      expect(api.fetchSchedules).not.toHaveBeenCalled();
      expect(api.fetchNotifications).not.toHaveBeenCalled();

      mq.matches = true;
      await act(async () => listener?.());
      expect(container.querySelector(".today-stack")).not.toBeNull();
      await waitFor(() => expect(api.fetchSchedules).toHaveBeenCalledTimes(1));
    } finally {
      delete (window as { matchMedia?: unknown }).matchMedia;
      resetLeftStackMedia();
    }
  });
});

// 화면(스크롤바 뺀) 너비. jsdom 은 0 이라 테스트마다 정한다
function setViewport(width: number) {
  Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: width });
}

describe("TodayScheduleCard 너비", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] };
    api.fetchLeaveApprovals.mockResolvedValue([]);
    api.fetchNotifications.mockResolvedValue([]);
    api.fetchSchedules.mockResolvedValue([]);
  });
  afterEach(() => {
    // 인스턴스에 덮어쓴 값을 지워 원래(프로토타입의) clientWidth 로 돌린다
    delete (document.documentElement as { clientWidth?: number }).clientWidth;
  });

  it("묶음 너비는 인트라넷 공통 본문 폭(1080px)의 시작점까지로, 페이지 본문 폭이 달라도 그대로다. 위 끝은 본문 첫 줄에 맞춘다", async () => {
    setViewport(1910);
    const { container } = render(
      <MemoryRouter initialEntries={["/intranet"]}>
        <div>
          <header />
          <div data-testid="panel" style={{ position: "absolute" }} />
          <div data-testid="page" style={{ paddingLeft: "24px", paddingTop: "40px" }} />
        </div>
        <TodayScheduleCard />
      </MemoryRouter>,
    );
    await screen.findByText("오늘 등록된 일정이 없습니다.");
    const rect = (left: number, width: number, top = 0) => () => ({ left, width, top, bottom: top, right: left + width, height: 0, x: left, y: top, toJSON: () => ({}) });
    screen.getByTestId("panel").getBoundingClientRect = rect(0, 800, 73);
    // 1910px 화면: 본문(1080px)이 415px 에서 시작하고 안쪽 여백 24px → 카드 오른쪽 끝이 본문 내용에서 20px 떨어지게 399px
    screen.getByTestId("page").getBoundingClientRect = rect(415, 1080, 73);
    fireEvent(window, new Event("resize"));
    const stack = container.querySelector<HTMLElement>(".today-stack")!;
    expect(stack.style.width).toBe("399px");
    // 위 끝은 본문 첫 줄(73 + 40)에 맞춘다 (헤더에 떠 있는 패널은 본문으로 보지 않는다)
    expect(stack.style.top).toBe("113px");

    // 스크롤해 본문 첫 줄이 헤더 아래로 올라가면 기본 위치(105px)에 머문다
    screen.getByTestId("page").getBoundingClientRect = rect(415, 1080, -300);
    fireEvent(window, new Event("scroll"));
    await waitFor(() => expect(stack.style.top).toBe("105px"));
    screen.getByTestId("page").getBoundingClientRect = rect(415, 1080, 73);
    fireEvent(window, new Event("scroll"));
    await waitFor(() => expect(stack.style.top).toBe("113px"));

    // 본문 폭이 다른 화면이어도(예: 960px) 묶음 너비는 바뀌지 않는다
    screen.getByTestId("page").getBoundingClientRect = rect(475, 960, 73);
    fireEvent(window, new Event("resize"));
    expect(stack.style.width).toBe("399px");

    // 최소 너비로도 본문과 겹치는 창 크기면 숨겼다가, 창이 넓어지면 다시 보인다
    setViewport(1500);
    fireEvent(window, new Event("resize"));
    expect(stack.style.visibility).toBe("hidden");
    setViewport(1830);
    fireEvent(window, new Event("resize"));
    expect(stack.style.visibility).toBe("");
    expect(stack.style.width).toBe("359px");
  });

  it("페이지를 옮기는 중이라 본문이 아직 없어도 너비는 바로 정하고, 위 끝은 본문이 붙는 순간 맞춘다", async () => {
    setViewport(1910);
    const { container } = render(
      <MemoryRouter initialEntries={["/intranet"]}>
        <div data-testid="route" />
        <TodayScheduleCard />
      </MemoryRouter>,
    );
    await screen.findByText("오늘 등록된 일정이 없습니다.");
    const stack = container.querySelector<HTMLElement>(".today-stack")!;
    expect(stack.style.width).toBe("399px");
    expect(stack.style.top).toBe(""); // 아직 본문이 없어 기본 위치(CSS 105px)

    // 지연 로딩된 페이지가 헤더와 본문을 붙인다 (헤더 73px 아래, 위 여백 32px)
    const header = document.createElement("header");
    const page = document.createElement("div");
    page.style.paddingTop = "32px";
    page.getBoundingClientRect = () => ({ left: 415, width: 1080, top: 73, bottom: 73, right: 1495, height: 0, x: 415, y: 73, toJSON: () => ({}) });
    act(() => {
      screen.getByTestId("route").append(header, page);
    });
    await waitFor(() => expect(stack.style.top).toBe("105px"));
    expect(stack.style.width).toBe("399px");
    expect(stack.style.visibility).toBe("");
  });
});
