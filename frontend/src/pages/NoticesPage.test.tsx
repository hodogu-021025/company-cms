import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: null, loading: false }) }));

const api = vi.hoisted(() => ({ fetchNoticePage: vi.fn() }));
vi.mock("../api/notices", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/notices")>();
  return { ...actual, fetchNoticePage: api.fetchNoticePage };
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
    expect(api.fetchNoticePage).toHaveBeenCalledWith(1, undefined);
    expect(screen.getByRole("button", { name: "2" })).toHaveAttribute("aria-current", "page");

    await userEvent.click(screen.getByRole("button", { name: "3" }));
    expect(await screen.findByText("공지 21")).toBeInTheDocument();
    expect(api.fetchNoticePage).toHaveBeenLastCalledWith(2, undefined);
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

  it("제목 앞에 [중요]·[이벤트]·[공지] 말머리가 붙는다", async () => {
    render(
      <MemoryRouter initialEntries={["/notices"]}>
        <NoticesPage />
      </MemoryRouter>,
    );
    const important = await screen.findByTestId("post-tag-IMPORTANT");
    expect(important).toHaveTextContent("[중요]");
    expect(important.style.color).toBe("var(--color-danger)");
    expect(screen.getByTestId("post-tag-EVENT")).toHaveTextContent("[이벤트]");
    expect(screen.getByTestId("post-tag-NOTICE")).toHaveTextContent("[공지]");
    expect(screen.getByText("정기 점검").closest("strong")).toHaveTextContent("[중요] 정기 점검");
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
    expect(api.fetchNoticePage).toHaveBeenLastCalledWith(1, undefined);

    await userEvent.click(screen.getByRole("tab", { name: "중요" }));
    await screen.findByText("공지 1");
    expect(api.fetchNoticePage).toHaveBeenLastCalledWith(0, "IMPORTANT");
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
