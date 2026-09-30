import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
const auth = vi.hoisted(() => ({ user: null as null | { userId: number; roles: string[] } }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));

const api = vi.hoisted(() => ({ fetchNoticePage: vi.fn(), fetchNoticeTeams: vi.fn(() => Promise.resolve(["개발팀", "영업팀"])) }));
vi.mock("../api/notices", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/notices")>();
  return { ...actual, fetchNoticePage: api.fetchNoticePage, fetchNoticeTeams: api.fetchNoticeTeams };
});

import { NoticesPage } from "./NoticesPage";

function pageOf(page: number, totalPages: number) {
  return {
    content: Array.from({ length: 10 }, (_, i) => ({
      id: page * 10 + i + 1,
      title: `공지 ${page * 10 + i + 1}`,
      summary: null,
      viewCount: 0,
      pinned: false,
      publishedAt: "2026-09-11T10:00:00",
      tag: "NOTICE",
      unread: false,
      categoryName: "공지사항",
      categoryAccessLevel: "PUBLIC",
      authorName: "관리자",
    })),
    page,
    size: 10,
    totalElements: totalPages * 10,
    totalPages,
  };
}

describe("NoticesPage 검색", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = { userId: 1, roles: ["ROLE_EMPLOYEE"] };
    window.scrollTo = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    api.fetchNoticePage.mockImplementation((page: number) => Promise.resolve(pageOf(page, 3)));
  });
  afterEach(() => {
    auth.user = null;
  });

  it("검색어를 넣으면 첫 페이지부터 검색하고, 결과가 없으면 알려 주며, 비우고 검색하면 전체로 돌아간다", async () => {
    render(
      <MemoryRouter initialEntries={["/intranet/notices?page=2"]}>
        <NoticesPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("공지 11")).toBeInTheDocument();
    api.fetchNoticePage.mockResolvedValue({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
    const box = screen.getByRole("search", { name: "공지사항" });
    // 검색창은 "공지 작성" 왼쪽에 있다
    expect(box.compareDocumentPosition(screen.getByRole("link", { name: "공지 작성" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.type(within(box).getByLabelText("공지사항 검색어"), "워크숍");
    await userEvent.click(within(box).getByRole("button", { name: "검색" }));
    expect(api.fetchNoticePage).toHaveBeenLastCalledWith(0, undefined, undefined, "all", undefined, "워크숍");
    expect(await screen.findByText('"워크숍"에 맞는 공지가 없습니다.')).toBeInTheDocument();

    await userEvent.clear(within(box).getByLabelText("공지사항 검색어"));
    await userEvent.click(within(box).getByRole("button", { name: "검색" }));
    expect(api.fetchNoticePage).toHaveBeenLastCalledWith(0, undefined, undefined, "all", undefined, undefined);
  });
});

describe("NoticesPage 페이지 나눔", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    api.fetchNoticePage.mockImplementation((page: number) => Promise.resolve(pageOf(page, 3)));
  });

  it("URL 의 ?page= 로 시작 페이지를 정하고, 번호를 누르면 다음 페이지를 읽는다", async () => {
    render(
      <MemoryRouter initialEntries={["/notices?page=2"]}>
        <NoticesPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("공지 11")).toBeInTheDocument();
    expect(api.fetchNoticePage).toHaveBeenCalledWith(1, undefined, undefined, undefined, undefined, undefined);
    expect(screen.getByRole("button", { name: "2" })).toHaveAttribute("aria-current", "page");

    await userEvent.click(screen.getByRole("button", { name: "3" }));
    expect(await screen.findByText("공지 21")).toBeInTheDocument();
    expect(api.fetchNoticePage).toHaveBeenLastCalledWith(2, undefined, undefined, undefined, undefined, undefined);
    expect(window.scrollTo).toHaveBeenCalled();
  });

  it("페이지가 하나뿐이면 번호를 그리지 않는다", async () => {
    api.fetchNoticePage.mockResolvedValue(pageOf(0, 1));
    render(
      <MemoryRouter initialEntries={["/notices"]}>
        <NoticesPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("공지 1")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "페이지 이동" })).toBeNull();
  });
});

describe("NoticesPage 말머리", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    const base = pageOf(0, 1);
    api.fetchNoticePage.mockResolvedValue({
      ...base,
      content: [
        { ...base.content[0], id: 1, title: "정기 점검", tag: "IMPORTANT" },
        { ...base.content[1], id: 2, title: "창립 기념 행사", tag: "EVENT" },
        { ...base.content[2], id: 3, title: "일반 안내", tag: "NOTICE" },
      ],
    });
  });

  it("제목 앞에 중요·이벤트·공지 말머리가 게시판 말머리와 같은 테두리 카드로 붙는다", async () => {
    render(
      <MemoryRouter initialEntries={["/notices"]}>
        <NoticesPage />
      </MemoryRouter>,
    );
    const important = await screen.findByTestId("post-tag-IMPORTANT");
    expect(important).toHaveTextContent(/^중요$/);
    // 속은 비고 테두리·글자에만 색 (일반게시판·익명게시판과 같은 모양)
    expect(important.style.color).toBe("var(--color-danger)");
    expect(important.style.border).toBe("1px solid var(--color-danger)");
    expect(important.style.backgroundColor).toBe("transparent");
    expect(important.style.borderRadius).toBe("6px");
    expect(screen.getByTestId("post-tag-EVENT")).toHaveTextContent(/^이벤트$/);
    expect(screen.getByTestId("post-tag-NOTICE")).toHaveTextContent(/^공지$/);
    // 게시판처럼 말머리 카드는 제목 위 줄에 따로 (제목 글자에 섞이지 않는다)
    expect(screen.getByText("정기 점검").closest("strong")).toHaveTextContent(/^정기 점검/);
    expect(important.closest("strong")).toBeNull();
  });
});

describe("NoticesPage 탭", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    api.fetchNoticePage.mockImplementation((page: number) => Promise.resolve(pageOf(page, 2)));
  });

  it("전체가 기본이고, 중요 탭을 누르면 그 말머리만 첫 페이지부터 읽는다", async () => {
    render(
      <MemoryRouter initialEntries={["/notices?page=2"]}>
        <NoticesPage />
      </MemoryRouter>,
    );
    await screen.findByText("공지 11");
    expect(screen.getByRole("tab", { name: "전체" })).toHaveAttribute("aria-selected", "true");
    expect(api.fetchNoticePage).toHaveBeenLastCalledWith(1, undefined, undefined, undefined, undefined, undefined);

    await userEvent.click(screen.getByRole("tab", { name: "중요" }));
    await screen.findByText("공지 1");
    expect(api.fetchNoticePage).toHaveBeenLastCalledWith(0, "IMPORTANT", undefined, undefined, undefined, undefined);
    expect(screen.getByRole("tab", { name: "중요" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("NoticesPage 새 글 표시", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    const base = pageOf(0, 1);
    api.fetchNoticePage.mockResolvedValue({
      ...base,
      content: [
        { ...base.content[0], id: 1, title: "아직 안 읽은 공지", unread: true },
        { ...base.content[1], id: 2, title: "읽은 공지", unread: false },
      ],
    });
  });

  it("읽지 않은 새 공지 제목 옆에만 N 이 붙는다", async () => {
    render(
      <MemoryRouter initialEntries={["/notices"]}>
        <NoticesPage />
      </MemoryRouter>,
    );
    const fresh = (await screen.findByText("아직 안 읽은 공지")).closest("strong")!;
    expect(within(fresh).getByLabelText("새 글")).toHaveTextContent("N");
    expect(within(screen.getByText("읽은 공지").closest("strong")!).queryByLabelText("새 글")).toBeNull();
  });
});

// 직원·관리자에게는 전체 공지 / 팀 공지 탭이 있고, 팀 공지 줄에는 부서 이름이 붙는다. 비회원에게는 탭이 없다
describe("NoticesPage 공지 범위", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    api.fetchNoticePage.mockResolvedValue({
      content: [
        { id: 1, title: "전체 공지 글", team: null, summary: null, viewCount: 0, pinned: false, publishedAt: "2026-09-11T10:00:00", tag: "NOTICE", unread: false, categoryName: "공지사항", categoryAccessLevel: "PUBLIC", authorName: "관리자" },
        { id: 2, title: "우리 팀 글", team: "플랫폼개발팀", summary: null, viewCount: 0, pinned: false, publishedAt: "2026-09-11T10:00:00", tag: "NOTICE", unread: false, categoryName: "공지사항", categoryAccessLevel: "PUBLIC", authorName: "팀장" },
      ],
      page: 0,
      size: 10,
      totalElements: 2,
      totalPages: 1,
    });
  });

  it("비회원에게는 범위 탭이 없고 scope 없이 읽는다", async () => {
    auth.user = null;
    render(
      <MemoryRouter initialEntries={["/notices"]}>
        <NoticesPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("전체 공지 글")).toBeInTheDocument();
    expect(screen.queryByRole("tablist", { name: "공지 범위" })).toBeNull();
    // 작성자 · 작성 시각 · 조회수
    expect(screen.getByText("관리자 · 2026-09-11 10:00 · 조회 0")).toBeInTheDocument();
    expect(api.fetchNoticePage).toHaveBeenCalledWith(0, undefined, undefined, undefined, undefined, undefined);
  });

  it("직원은 전체 공지가 기본이고, 팀 공지 탭을 누르면 scope=team 으로 다시 읽으며 부서 이름이 붙는다", async () => {
    auth.user = { userId: 7, roles: ["ROLE_EMPLOYEE"] };
    render(
      <MemoryRouter initialEntries={["/intranet/notices"]}>
        <NoticesPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("우리 팀 글")).toBeInTheDocument();
    expect(api.fetchNoticePage).toHaveBeenCalledWith(0, undefined, undefined, "all", undefined, undefined);
    const tabs = screen.getByRole("tablist", { name: "공지 범위" });
    expect(within(tabs).getByRole("tab", { name: "전체 공지" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("post-team")).toHaveTextContent("플랫폼개발팀");

    // 전체 공지에서는 말머리 탭
    expect(screen.getByRole("tablist", { name: "공지 종류" })).toBeInTheDocument();

    await userEvent.click(within(tabs).getByRole("tab", { name: "팀 공지" }));
    expect(api.fetchNoticePage).toHaveBeenLastCalledWith(0, undefined, undefined, "team", undefined, undefined);
    expect(within(tabs).getByRole("tab", { name: "팀 공지" })).toHaveAttribute("aria-selected", "true");

    // 팀 공지에서는 말머리 대신 팀 탭: 전체 + 모든 부서 (다른 팀 공지도 볼 수 있다)
    expect(screen.queryByRole("tablist", { name: "공지 종류" })).toBeNull();
    const teamTabs = await screen.findByRole("tablist", { name: "팀" });
    expect(within(teamTabs).getAllByRole("tab").map((t) => t.textContent)).toEqual(["전체", "개발팀", "영업팀"]);
    expect(within(teamTabs).getByRole("tab", { name: "전체" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(within(teamTabs).getByRole("tab", { name: "영업팀" }));
    expect(api.fetchNoticePage).toHaveBeenLastCalledWith(0, undefined, undefined, "team", "영업팀", undefined);
    expect(within(teamTabs).getByRole("tab", { name: "영업팀" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("NoticesPage 빈 목록", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    api.fetchNoticePage.mockResolvedValue({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
  });

  it("팀 공지가 없으면 다른 화면과 같은 빈 상태 카드로 알린다", async () => {
    auth.user = { userId: 7, roles: ["ROLE_EMPLOYEE"] };
    render(
      <MemoryRouter initialEntries={["/intranet/notices?scope=team"]}>
        <NoticesPage />
      </MemoryRouter>,
    );
    const empty = await screen.findByRole("status");
    expect(empty).toHaveTextContent("팀 공지가 없습니다.");
    expect(screen.queryByRole("list")).toBeNull();
  });
});
