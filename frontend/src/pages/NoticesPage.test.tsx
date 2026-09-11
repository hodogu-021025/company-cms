import { render, screen } from "@testing-library/react";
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
    expect(api.fetchNoticePage).toHaveBeenCalledWith(1);
    expect(screen.getByRole("button", { name: "2" })).toHaveAttribute("aria-current", "page");

    await userEvent.click(screen.getByRole("button", { name: "3" }));
    expect(await screen.findByText("공지 21")).toBeInTheDocument();
    expect(api.fetchNoticePage).toHaveBeenLastCalledWith(2);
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
