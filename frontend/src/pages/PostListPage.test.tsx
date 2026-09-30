import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] }, loading: false }) }));

const api = vi.hoisted(() => ({ fetchBoardPage: vi.fn() }));
vi.mock("../api/notices", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/notices")>();
  return { ...actual, fetchBoardPage: api.fetchBoardPage };
});

import { PostListPage } from "./PostListPage";

function pageOf(page: number, totalPages: number) {
  return {
    content: Array.from({ length: 10 }, (_, i) => ({
      id: page * 10 + i + 1,
      title: `게시글 ${page * 10 + i + 1}`,
      summary: null,
      viewCount: 0,
      pinned: page === 0 && i === 0,
      publishedAt: "2026-09-11T10:00:00",
      tag: "GENERAL",
      categoryName: "게시판",
      categoryAccessLevel: "EMPLOYEE", unread: false,
      authorName: "김직원",
      // 첫 글에만 댓글이 있다
      commentCount: page === 0 && i === 0 ? 3 : 0,
    })),
    page,
    size: 10,
    totalElements: totalPages * 10,
    totalPages,
  };
}

describe("PostListPage 검색", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    api.fetchBoardPage.mockImplementation((page: number) => Promise.resolve(pageOf(page, 4)));
  });

  it("검색어를 넣으면 지금 탭에서 첫 페이지부터 검색하고, 결과가 없으면 알려 준다", async () => {
    render(
      <MemoryRouter initialEntries={["/board?tab=anonymous&page=2"]}>
        <PostListPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("게시글 11")).toBeInTheDocument();
    api.fetchBoardPage.mockResolvedValue({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
    const box = screen.getByRole("search", { name: "게시판" });
    // 검색창은 "내 글" 왼쪽에 있다
    expect(box.compareDocumentPosition(screen.getByRole("link", { name: "내 글" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.type(within(box).getByLabelText("게시판 검색어"), "동호회");
    await userEvent.click(within(box).getByRole("button", { name: "검색" }));
    expect(api.fetchBoardPage).toHaveBeenLastCalledWith(0, "ANONYMOUS", undefined, "동호회");
    expect(await screen.findByText('"동호회"에 맞는 게시글이 없습니다.')).toBeInTheDocument();
  });
});

describe("PostListPage 페이지 나눔", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    api.fetchBoardPage.mockImplementation((page: number) => Promise.resolve(pageOf(page, 4)));
  });

  it("첫 페이지를 읽어 고정글 표시와 함께 보여주고, 다음 페이지로 넘어간다", async () => {
    render(
      <MemoryRouter initialEntries={["/board"]}>
        <PostListPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("게시글 1")).toBeInTheDocument();
    expect(screen.getByText("고정")).toBeInTheDocument();
    // 댓글이 있는 글만 제목 뒤에 댓글 수가 붙는다
    expect(screen.getAllByLabelText(/^댓글 \d+개$/)).toHaveLength(1);
    expect(screen.getByLabelText("댓글 3개")).toHaveTextContent("[3]");
    expect(api.fetchBoardPage).toHaveBeenCalledWith(0, "GENERAL", undefined, undefined);

    await userEvent.click(screen.getByRole("button", { name: "다음 페이지" }));
    expect(await screen.findByText("게시글 11")).toBeInTheDocument();
    expect(api.fetchBoardPage).toHaveBeenLastCalledWith(1, "GENERAL", undefined, undefined);
    expect(screen.queryByText("게시글 1")).toBeNull();
  });

  it("글이 없으면 안내 문구만 보이고 번호는 없다", async () => {
    api.fetchBoardPage.mockResolvedValue({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
    render(
      <MemoryRouter initialEntries={["/board"]}>
        <PostListPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("등록된 게시글이 없습니다.")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "페이지 이동" })).toBeNull();
  });
});

describe("PostListPage 말머리 카드", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    const base = pageOf(0, 1);
    api.fetchBoardPage.mockResolvedValue({
      ...base,
      content: [
        { ...base.content[0], id: 1, title: "일반 글", tag: "GENERAL", pinned: false },
        { ...base.content[1], id: 2, title: "익명 글", tag: "ANONYMOUS", authorName: "익명" },
      ],
      totalElements: 2,
    });
  });

  it("일반게시판은 파란 테두리, 익명게시판은 빨간 테두리 카드(속은 비어 있음)가 제목 앞에 붙고 작성자는 익명이다", async () => {
    render(
      <MemoryRouter initialEntries={["/board"]}>
        <PostListPage />
      </MemoryRouter>,
    );
    const general = await screen.findByTestId("post-tag-GENERAL");
    expect(general).toHaveTextContent("일반게시판");
    expect(general.style.borderColor).toBe("rgb(37, 99, 235)");
    expect(general.style.color).toBe("rgb(37, 99, 235)");
    expect(general.style.backgroundColor).toBe("transparent");
    const anonymous = screen.getByTestId("post-tag-ANONYMOUS");
    expect(anonymous).toHaveTextContent("익명게시판");
    expect(anonymous.style.borderColor).toBe("rgb(220, 38, 38)");
    expect(anonymous.style.color).toBe("rgb(220, 38, 38)");
    // 작성자 · 작성 시각 · 조회수
    expect(screen.getByText("익명 · 2026-09-11 10:00 · 조회 0")).toBeInTheDocument();
  });
});

describe("PostListPage 게시판 탭", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    api.fetchBoardPage.mockImplementation((page: number) => Promise.resolve(pageOf(page, 2)));
  });

  it("기본은 일반게시판이고, 익명게시판 탭을 누르면 그 말머리 글을 첫 페이지부터 읽는다", async () => {
    render(
      <MemoryRouter initialEntries={["/board?page=2"]}>
        <PostListPage />
      </MemoryRouter>,
    );
    await screen.findByText("게시글 11");
    expect(screen.getByRole("tab", { name: "일반게시판" })).toHaveAttribute("aria-selected", "true");
    expect(api.fetchBoardPage).toHaveBeenLastCalledWith(1, "GENERAL", undefined, undefined);
    expect(screen.getByRole("link", { name: "글 작성" })).toHaveAttribute("href", "/board/new?tag=GENERAL");

    await userEvent.click(screen.getByRole("tab", { name: "익명게시판" }));
    await screen.findByText("게시글 1");
    expect(api.fetchBoardPage).toHaveBeenLastCalledWith(0, "ANONYMOUS", undefined, undefined);
    expect(screen.getByRole("tab", { name: "익명게시판" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("link", { name: "글 작성" })).toHaveAttribute("href", "/board/new?tag=ANONYMOUS");
  });
});
