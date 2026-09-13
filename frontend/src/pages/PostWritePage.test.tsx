import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));

const api = vi.hoisted(() => ({ apiJson: vi.fn(), downloadFile: vi.fn() }));
vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return { ...actual, apiJson: api.apiJson, downloadFile: api.downloadFile };
});

import { PostWritePage } from "./PostWritePage";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/board/new" element={<PostWritePage />} />
        <Route path="/board/:id/edit" element={<PostWritePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("PostWritePage 제목", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // 카테고리 목록이 아직 오지 않은 상태를 흉내낸다: 제목은 이것과 무관하게 바로 정해져야 한다
    api.apiJson.mockReturnValue(new Promise(() => {}));
  });

  it("공지 작성은 카테고리 목록을 기다리지 않고 처음부터 '공지 작성'이다", () => {
    renderAt("/board/new?category=notice");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("공지 작성");
  });

  it("게시판 글쓰기는 '게시글 작성', 공지 수정은 '공지 수정'이다", async () => {
    const { unmount } = renderAt("/board/new");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("게시글 작성");
    unmount();

    // 수정 화면은 글을 읽어 온 뒤에 폼을 그린다 (카테고리 목록은 여전히 오지 않은 상태)
    api.apiJson.mockImplementation((url: string) =>
      url === "/posts/5"
        ? Promise.resolve({ id: 5, title: "공지 제목", tag: "NOTICE", content: "본문", summary: null, categoryId: 3, categoryName: "공지사항", authorId: 1, authorName: "나", status: "PUBLISHED", viewCount: 0, attachments: [], createdAt: "", updatedAt: "" })
        : new Promise(() => {}),
    );
    renderAt("/board/5/edit?category=notice");
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("공지 수정");
  });
});

describe("PostWritePage 카테고리(말머리)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.apiJson.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/categories") return Promise.resolve([{ id: 3, slug: "notice" }, { id: 4, slug: "employee-board" }]);
      if (url === "/posts" && init?.method === "POST") return Promise.resolve({ postId: 9 });
      return Promise.reject(new Error(`unexpected ${url}`));
    });
  });

  it("공지 작성은 공지·중요·이벤트 중 고르고(기본 공지), 고른 말머리를 함께 보낸다", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    renderAt("/board/new?category=notice");
    expect(screen.getByRole("radio", { name: "공지" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "중요" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "이벤트" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "일반게시판" })).toBeNull();

    await userEvent.click(screen.getByRole("radio", { name: "중요" }));
    await userEvent.type(screen.getByLabelText("제목 *"), "서버 점검");
    await userEvent.type(screen.getByLabelText("내용 *"), "내용");
    await userEvent.click(screen.getByRole("button", { name: "등록" }));

    const call = api.apiJson.mock.calls.find(([url, init]) => url === "/posts" && init?.method === "POST");
    expect(call).toBeDefined();
    expect(JSON.parse(call![1].body as string)).toMatchObject({ categoryId: 3, title: "서버 점검", tag: "IMPORTANT" });
  });

  it("게시글 작성은 일반게시판·익명게시판 중 고른다 (기본 일반게시판)", () => {
    renderAt("/board/new");
    expect(screen.getByRole("radio", { name: "일반게시판" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "익명게시판" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "공지" })).toBeNull();
  });
});
