import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
const auth = vi.hoisted(() => ({ roles: ["ROLE_EMPLOYEE"] as string[] }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: { userId: 1, username: "me", roles: auth.roles }, loading: false }) }));

const api = vi.hoisted(() => ({ apiJson: vi.fn(), downloadFile: vi.fn(), fetchBlob: vi.fn() }));
vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return { ...actual, apiJson: api.apiJson, downloadFile: api.downloadFile, fetchBlob: api.fetchBlob };
});

import { PostDetailPage } from "./PostDetailPage";

const NOTICE_CATEGORY = 3;
const BOARD_CATEGORY = 4;

function post(categoryId: number) {
  return {
    id: 5,
    title: "글 제목",
    content: "본문",
    categoryId,
    categorySlug: categoryId === NOTICE_CATEGORY ? "notice" : "employee-board",
    tag: categoryId === NOTICE_CATEGORY ? "NOTICE" : "GENERAL",
    categoryName: categoryId === NOTICE_CATEGORY ? "공지사항" : "게시판",
    authorId: 1,
    authorName: "작성자",
    status: "PUBLISHED",
    viewCount: 0,
    attachments: [],
    createdAt: "2026-09-11T10:00:00",
    updatedAt: "2026-09-11T10:00:00",
  };
}

function renderAt(path: string, categoryId: number) {
  api.apiJson.mockImplementation((url: string) => {
    if (url === "/posts/5") return Promise.resolve(post(categoryId));
    return Promise.reject(new Error(`unexpected ${url}`));
  });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/board/:id" element={<PostDetailPage />} />
        <Route path="/notices/:id" element={<PostDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("PostDetailPage 돌아갈 목록", () => {
  beforeEach(() => vi.clearAllMocks());

  it("위쪽 '공지사항'을 누르면 인트라넷 공지 목록으로 가고, 아래 '목록으로' 링크는 없다", async () => {
    renderAt("/board/5", NOTICE_CATEGORY);
    await screen.findByText("글 제목");
    await vi.waitFor(() => expect(screen.getByRole("link", { name: "공지사항" })).toHaveAttribute("href", "/intranet/notices"));
    expect(screen.queryByRole("link", { name: "목록으로" })).toBeNull();
    // 수정 화면도 공지로 열리도록 카테고리를 넘긴다
    expect(screen.getByRole("link", { name: "수정" })).toHaveAttribute("href", "/board/5/edit?category=notice");
  });

  it("게시판 글은 위쪽 '게시판'이 게시판 목록으로 이어진다", async () => {
    renderAt("/board/5", BOARD_CATEGORY);
    await screen.findByText("글 제목");
    expect(screen.getByRole("link", { name: "게시판" })).toHaveAttribute("href", "/board");
    // 공지 여부는 글 응답의 categorySlug 로 알므로 카테고리 목록은 부르지 않는다
    expect(api.apiJson).not.toHaveBeenCalledWith("/categories");
  });

});

describe("PostDetailPage 본문 링크", () => {
  beforeEach(() => vi.clearAllMocks());

  it("본문 속 주소는 링크로 그린다 (우리 사이트 주소는 앱 안 이동)", async () => {
    api.apiJson.mockImplementation((url: string) => {
      if (url === "/posts/5") return Promise.resolve({ ...post(BOARD_CATEGORY), content: "참고 https://example.com/a 와 http://localhost:3000/board/7 입니다" });
      return Promise.reject(new Error(`unexpected ${url}`));
    });
    render(
      <MemoryRouter initialEntries={["/board/5"]}>
        <Routes>
          <Route path="/board/:id" element={<PostDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    const external = await screen.findByRole("link", { name: "https://example.com/a" });
    expect(external).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("link", { name: "http://localhost:3000/board/7" })).toHaveAttribute("href", "/board/7");
  });
});

describe("PostDetailPage 익명게시판", () => {
  beforeEach(() => vi.clearAllMocks());

  function renderAnonymous(authorName: string, authorId: number | null) {
    api.apiJson.mockImplementation((url: string) => {
      if (url === "/posts/5") return Promise.resolve({ ...post(BOARD_CATEGORY), tag: "ANONYMOUS", authorName, authorId });
      return Promise.reject(new Error(`unexpected ${url}`));
    });
    return render(
      <MemoryRouter initialEntries={["/board/5"]}>
        <Routes>
          <Route path="/board/:id" element={<PostDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("다른 사람에게는 익명으로, 본인·관리자에게는 '익명 (실명)'으로 보인다", async () => {
    const first = renderAnonymous("익명", null);
    expect(await screen.findByTestId("post-tag-ANONYMOUS")).toHaveTextContent("익명게시판");
    expect(screen.getByText(/^익명 · /)).toBeInTheDocument();
    first.unmount();

    renderAnonymous("작성자", 1);
    expect(await screen.findByText(/^익명 \(작성자\) · /)).toBeInTheDocument();
  });
});

describe("PostDetailPage 사진 첨부", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom 에는 object URL 이 없다
    URL.createObjectURL = vi.fn(() => "blob:photo");
    URL.revokeObjectURL = vi.fn();
    api.fetchBlob.mockResolvedValue(new Blob(["img"], { type: "image/png" }));
  });

  it("이미지 첨부는 본문 아래에 사진으로 보이고, 문서 첨부는 목록에만 남는다", async () => {
    api.apiJson.mockImplementation((url: string) => {
      if (url === "/posts/5")
        return Promise.resolve({
          ...post(BOARD_CATEGORY),
          attachments: [
            { id: 1, originalFilename: "현장.jpg", downloadUrl: "/attachments/1/download", fileSize: 1200, contentType: "image/jpeg" },
            { id: 2, originalFilename: "보고서.pdf", downloadUrl: "/attachments/2/download", fileSize: 3000, contentType: "application/pdf" },
            { id: 3, originalFilename: "스캔.PNG", downloadUrl: "/attachments/3/download", fileSize: 900, contentType: null },
          ],
        });
      return Promise.reject(new Error(`unexpected ${url}`));
    });
    render(
      <MemoryRouter initialEntries={["/board/5"]}>
        <Routes>
          <Route path="/board/:id" element={<PostDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    const photo = await screen.findByRole("img", { name: "현장.jpg" });
    expect(photo).toHaveAttribute("src", "blob:photo");
    expect(await screen.findByRole("img", { name: "스캔.PNG" })).toBeInTheDocument(); // contentType 이 없어도 확장자로 판단
    expect(screen.queryByRole("img", { name: "보고서.pdf" })).toBeNull();
    expect(api.fetchBlob).toHaveBeenCalledWith("/attachments/1/download");
    // 목록에는 셋 다 남아 내려받을 수 있다
    expect(screen.getByRole("button", { name: /현장\.jpg/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /보고서\.pdf/ })).toBeInTheDocument();
  });
});

describe("PostDetailPage 고정", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.roles = ["ROLE_EMPLOYEE"];
  });

  it("관리자는 게시된 글을 고정하고 풀 수 있고, 직원 작성자에게는 고정 버튼이 없다", async () => {
    renderAt("/board/5", BOARD_CATEGORY);
    await screen.findByText("글 제목");
    expect(screen.queryByRole("button", { name: "고정" })).toBeNull();
  });

  it("관리자가 고정을 누르면 고정 API 를 부르고 버튼이 고정 해제로 바뀐다", async () => {
    auth.roles = ["ROLE_ADMIN"];
    renderAt("/board/5", BOARD_CATEGORY);
    const base = api.apiJson.getMockImplementation()!;
    api.apiJson.mockImplementation((url: string, init?: RequestInit) =>
      url === "/admin/posts/5/pin" ? Promise.resolve(undefined) : base(url, init),
    );
    await userEvent.click(await screen.findByRole("button", { name: "고정" }));
    expect(api.apiJson).toHaveBeenCalledWith("/admin/posts/5/pin", { method: "POST" });
    expect(await screen.findByRole("button", { name: "고정 해제" })).toHaveAttribute("aria-pressed", "true");
  });
});
