import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toDateKey } from "../../api/schedules";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));
const auth = vi.hoisted(() => ({ user: { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"], department: "플랫폼개발팀" } as Record<string, unknown> }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));
// 공휴일: 테스트가 정한 날만 공휴일로 본다 (서버를 부르지 않는다)
const holidays = vi.hoisted(() => ({ byDate: {} as Record<string, string> }));
vi.mock("../../api/holidays", () => ({ useHolidays: () => undefined, holidayName: (key: string) => holidays.byDate[key] ?? null }));

const api = vi.hoisted(() => ({
  fetchNoticePreview: vi.fn(),
  fetchBoardPosts: vi.fn(),
  fetchSchedules: vi.fn(),
}));
vi.mock("../../api/notices", () => ({ fetchNoticePreview: api.fetchNoticePreview, fetchBoardPosts: api.fetchBoardPosts }));
vi.mock("../../api/schedules", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/schedules")>();
  return { ...actual, fetchSchedules: api.fetchSchedules };
});

import { IntranetHomePage } from "./IntranetHomePage";

function renderPage() {
  return render(
    <MemoryRouter>
      <IntranetHomePage />
    </MemoryRouter>,
  );
}

describe("IntranetHomePage 일정 칸", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchNoticePreview.mockResolvedValue([]);
    api.fetchBoardPosts.mockResolvedValue([]);
  });

  it("오늘 일정이 있으면 이번 주 띠 아래에 시간·제목·종류·내용을 풀어서 보여준다", async () => {
    const today = toDateKey(new Date());
    api.fetchSchedules.mockResolvedValue([
      { id: 1, date: today, startHour: 10, endHour: 12, type: "TEAM", title: "주간 회의", description: "3층 회의실", ownerId: 1, ownerName: "김직원", editable: true },
      { id: 2, date: today, startHour: 15, endHour: 16, type: "PERSONAL", title: "치과", description: null, ownerId: 1, ownerName: "김직원", editable: true },
    ]);
    renderPage();
    expect(await screen.findByText("오늘 일정 2건")).toBeInTheDocument();
    expect(screen.getByText("10:00~12:00")).toBeInTheDocument();
    expect(screen.getByText("3층 회의실")).toBeInTheDocument();
    expect(screen.getByText("팀일정")).toBeInTheDocument();
    expect(screen.getByText("개인일정")).toBeInTheDocument();
  });

  it("일정을 불러오지 못하면 일정이 없다고 하지 않고 오류와 다시 시도를 보여준다", async () => {
    api.fetchSchedules.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce([]);
    renderPage();
    expect(await screen.findByText("일정을 불러오지 못했습니다.")).toBeInTheDocument();
    expect(screen.queryByText("이번 주에 등록된 일정이 없습니다.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText("이번 주에 등록된 일정이 없습니다.")).toBeInTheDocument();
  });

  it("이번 주 띠에 공휴일 이름을 표시한다", async () => {
    const today = new Date();
    holidays.byDate[toDateKey(today)] = "테스트기념일";
    try {
      api.fetchSchedules.mockResolvedValue([]);
      renderPage();
      expect(await screen.findByText("테스트기념일")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: new RegExp(`${today.getMonth() + 1}월 ${today.getDate()}일 테스트기념일 일정 보기`) })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "이번 주 일정" })).toBeInTheDocument();
    } finally {
      delete holidays.byDate[toDateKey(today)];
    }
  });

  it("이번 주 일정은 있지만 오늘 것이 없으면 그렇다고 알려준다", async () => {
    const other = new Date();
    other.setDate(other.getDate() + (other.getDay() === 0 ? -1 : 1));
    api.fetchSchedules.mockResolvedValue([
      { id: 3, date: toDateKey(other), startHour: 9, endHour: 10, type: "COMPANY", title: "점검", description: null, ownerId: 1, ownerName: "김직원", editable: true },
    ]);
    renderPage();
    expect(await screen.findByText("오늘은 등록된 일정이 없습니다.")).toBeInTheDocument();
  });

  it("띠에서 다른 날을 누르면 일정 페이지로 나가지 않고 그 날의 세부 일정이 아래에 펼쳐진다", async () => {
    const other = new Date();
    other.setDate(other.getDate() + (other.getDay() === 0 ? -1 : 1));
    api.fetchSchedules.mockResolvedValue([
      { id: 3, date: toDateKey(other), startHour: 9, endHour: 10, type: "COMPANY", title: "서버 점검", description: "전 직원 공지", ownerId: 2, ownerName: "박팀장", editable: false },
    ]);
    renderPage();
    await screen.findByText("오늘은 등록된 일정이 없습니다.");

    fireEvent.click(screen.getByRole("button", { name: `${other.getMonth() + 1}월 ${other.getDate()}일 일정 보기` }));
    expect(screen.getByText(/일정 1건$/)).toBeInTheDocument();
    expect(screen.getByText("09:00~10:00")).toBeInTheDocument();
    // 제목은 띠의 칩과 아래 세부 목록 두 곳에 나온다
    expect(screen.getAllByText("서버 점검")).toHaveLength(2);
    expect(screen.getByText("전 직원 공지")).toBeInTheDocument();
    expect(screen.getByText("박팀장")).toBeInTheDocument();
    // 날짜 칸은 링크가 아니라 버튼이다
    expect(screen.queryByRole("link", { name: /일정 보기/ })).toBeNull();
  });
});

describe("IntranetHomePage 게시판 칸", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchNoticePreview.mockResolvedValue([]);
    api.fetchSchedules.mockResolvedValue([]);
    api.fetchBoardPosts.mockImplementation((_size: number, tag: string) =>
      Promise.resolve([
        { id: tag === "GENERAL" ? 1 : 2, title: tag === "GENERAL" ? "일반 글" : "익명 글", tag, summary: null, viewCount: 0, pinned: false, publishedAt: "2026-09-11T10:00:00", categoryName: "게시판", categoryAccessLevel: "EMPLOYEE", unread: false, authorName: tag === "GENERAL" ? "김직원" : "익명" },
      ]),
    );
  });

  it("게시글 카드 하나 안에서 왼쪽 일반 / 오른쪽 익명 두 열로 나눠 보여준다 (소제목 없이 태그 배지로 구분)", async () => {
    renderPage();
    expect(await screen.findByText("일반 글")).toBeInTheDocument();
    expect(screen.getByText("익명 글")).toBeInTheDocument();
    expect(api.fetchBoardPosts).toHaveBeenCalledWith(5, "GENERAL");
    expect(api.fetchBoardPosts).toHaveBeenCalledWith(5, "ANONYMOUS");
    const card = screen.getByRole("heading", { name: "게시글" }).closest("section")!;
    expect(within(card).getByRole("link", { name: "더 보기 ›" })).toHaveAttribute("href", "/board");
    const general = within(card).getByLabelText("일반게시판");
    const anonymous = within(card).getByLabelText("익명게시판");
    expect(within(general).getByText("일반 글")).toBeInTheDocument();
    expect(within(anonymous).getByText("익명 글")).toBeInTheDocument();
    expect(within(anonymous).getByText(/^익명 · /)).toBeInTheDocument();
    // 소제목·전체 링크 없이 카드 하나뿐
    expect(screen.queryByRole("heading", { name: /게시판$/ })).toBeNull();
    expect(screen.queryByRole("link", { name: "전체 ›" })).toBeNull();
  });
});

describe("IntranetHomePage 공지 칸", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchSchedules.mockResolvedValue([]);
    api.fetchBoardPosts.mockResolvedValue([]);
    api.fetchNoticePreview.mockImplementation((_size: number, scope: string) =>
      Promise.resolve(
        scope === "team"
          ? [{ id: 12, title: "우리 팀 회식", tag: "NOTICE", team: "플랫폼개발팀", summary: null, viewCount: 0, pinned: false, publishedAt: "2026-09-11T10:00:00", categoryName: "공지사항", categoryAccessLevel: "PUBLIC", unread: false, authorName: "팀장" }]
          : [{ id: 11, title: "전사 워크숍", tag: "IMPORTANT", team: null, summary: null, viewCount: 0, pinned: false, publishedAt: "2026-09-11T10:00:00", categoryName: "공지사항", categoryAccessLevel: "PUBLIC", unread: false, authorName: "관리자" }],
      ),
    );
  });

  it("공지 카드는 왼쪽 전체 공지 / 오른쪽 팀 공지 두 열로 나뉘고, 팀 공지 줄에는 부서 이름이 붙는다", async () => {
    renderPage();
    expect(await screen.findByText("전사 워크숍")).toBeInTheDocument();
    expect(api.fetchNoticePreview).toHaveBeenCalledWith(5, "all");
    expect(api.fetchNoticePreview).toHaveBeenCalledWith(5, "team");
    const card = screen.getByRole("heading", { name: "공지사항" }).closest("section")!;
    expect(within(card).getByRole("link", { name: "더 보기 ›" })).toHaveAttribute("href", "/intranet/notices");
    const all = within(card).getByLabelText("전체 공지");
    const team = within(card).getByLabelText("팀 공지");
    expect(within(all).getByText("전사 워크숍")).toBeInTheDocument();
    expect(within(team).getByText("우리 팀 회식")).toBeInTheDocument();
    expect(within(team).getByTestId("post-team")).toHaveTextContent("플랫폼개발팀");
  });

  it("부서가 없는 계정은 팀 공지 칸에 부서 미배정을 알린다", async () => {
    auth.user = { ...auth.user, department: null };
    api.fetchNoticePreview.mockResolvedValue([]);
    try {
      renderPage();
      expect(await screen.findByText("부서가 배정되지 않아 팀 공지가 없습니다.")).toBeInTheDocument();
    } finally {
      auth.user = { ...auth.user, department: "플랫폼개발팀" };
    }
  });

  it("목록 하나가 실패해도 나머지는 보이고, 실패한 칸만 다시 시도한다", async () => {
    let teamCalls = 0;
    api.fetchNoticePreview.mockImplementation((_size: number, scope: string) => {
      if (scope === "team") {
        teamCalls += 1;
        return teamCalls === 1 ? Promise.reject(new Error("down")) : Promise.resolve([]);
      }
      return Promise.resolve([{ id: 12, title: "전사 공지", tag: "NOTICE", team: null, summary: null, viewCount: 0, pinned: false, publishedAt: "2026-09-11T10:00:00", categoryName: "공지사항", categoryAccessLevel: "PUBLIC", unread: false, authorName: "관리자" }]);
    });
    renderPage();
    expect(await screen.findByText("전사 공지")).toBeInTheDocument();
    const team = screen.getByLabelText("팀 공지");
    expect(await within(team).findByText("불러오지 못했습니다.")).toBeInTheDocument();
    fireEvent.click(within(team).getByRole("button", { name: "다시 시도" }));
    expect(await within(team).findByText("우리 팀 공지가 없습니다.")).toBeInTheDocument();
    expect(teamCalls).toBe(2);
  });

  it("팀 공지가 없으면 그 열만 빈 상태 카드로 알린다", async () => {
    api.fetchNoticePreview.mockImplementation((_size: number, scope: string) => Promise.resolve(scope === "team" ? [] : [{ id: 11, title: "전사 워크숍", tag: "NOTICE", team: null, summary: null, viewCount: 0, pinned: false, publishedAt: "2026-09-11T10:00:00", categoryName: "공지사항", categoryAccessLevel: "PUBLIC", unread: false, authorName: "관리자" }]));
    renderPage();
    expect(await screen.findByText("전사 워크숍")).toBeInTheDocument();
    expect(screen.getByText("우리 팀 공지가 없습니다.")).toBeInTheDocument();
  });
});
