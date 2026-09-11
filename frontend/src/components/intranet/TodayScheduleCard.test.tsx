import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SCHEDULES_CHANGED_EVENT, toDateKey } from "../../api/schedules";

const auth = vi.hoisted(() => ({ user: { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] } as { userId: number; username: string; roles: string[] } | null }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));

const api = vi.hoisted(() => ({ fetchSchedules: vi.fn() }));
vi.mock("../../api/schedules", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/schedules")>();
  return { ...actual, fetchSchedules: api.fetchSchedules };
});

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
    expect(screen.getByRole("link", { name: "일정표 열기 ›" })).toHaveAttribute("href", "/intranet/schedule");
  });

  it("공개 사이트나 직원이 아닌 사용자에게는 그리지 않는다", () => {
    const { container, unmount } = renderAt("/");
    expect(container).toBeEmptyDOMElement();
    unmount();

    auth.user = { userId: 3, username: "member", roles: ["ROLE_MEMBER"] };
    const second = renderAt("/intranet");
    expect(second.container).toBeEmptyDOMElement();
    expect(api.fetchSchedules).not.toHaveBeenCalled();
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
