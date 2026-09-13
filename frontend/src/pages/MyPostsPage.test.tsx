import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));

const api = vi.hoisted(() => ({ fetchMyPostsPage: vi.fn() }));
vi.mock("../api/notices", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/notices")>();
  return { ...actual, fetchMyPostsPage: api.fetchMyPostsPage };
});

import { MyPostsPage } from "./MyPostsPage";

function post(id: number, title: string, draft: boolean) {
  return { id, title, tag: "GENERAL" as const, summary: null, viewCount: 3, pinned: false, publishedAt: draft ? null : "2026-09-11T10:00:00", categoryName: "게시판", categoryAccessLevel: "EMPLOYEE", unread: false, authorName: "나" };
}

describe("MyPostsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
  });

  it("서버가 준 순서대로(임시저장이 먼저) 보여주고 번호로 다음 페이지를 읽는다", async () => {
    api.fetchMyPostsPage.mockImplementation((page: number) =>
      Promise.resolve(
        page === 0
          ? { content: [post(9, "초안", true), post(8, "발행 글", false)], page: 0, size: 10, totalElements: 12, totalPages: 2 }
          : { content: [post(1, "오래된 글", false)], page: 1, size: 10, totalElements: 12, totalPages: 2 },
      ),
    );
    render(
      <MemoryRouter initialEntries={["/board/my"]}>
        <MyPostsPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("초안")).toBeInTheDocument();
    const titles = screen.getAllByRole("link").map((a) => a.querySelector("strong")?.textContent);
    expect(titles).toEqual(["초안", "발행 글"]);
    expect(screen.getByText("임시저장")).toBeInTheDocument();
    expect(screen.getByText("이어서 작성하려면 클릭")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "2" }));
    expect(await screen.findByText("오래된 글")).toBeInTheDocument();
    expect(api.fetchMyPostsPage).toHaveBeenLastCalledWith(1);
  });

  it("글이 없으면 안내 문구를 보여준다", async () => {
    api.fetchMyPostsPage.mockResolvedValue({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
    render(
      <MemoryRouter initialEntries={["/board/my"]}>
        <MyPostsPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("작성한 글이 없습니다.")).toBeInTheDocument();
  });
});
