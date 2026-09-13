import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: { userId: 1, username: "me", roles: ["ROLE_EMPLOYEE"] }, loading: false }) }));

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
    if (url === "/categories") return Promise.resolve([{ id: NOTICE_CATEGORY, slug: "notice" }, { id: BOARD_CATEGORY, slug: "employee-board" }]);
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

  it("인트라넷(/board/:id)에서 연 공지는 인트라넷 공지 목록으로 돌아간다", async () => {
    renderAt("/board/5", NOTICE_CATEGORY);
    await screen.findByText("글 제목");
    await vi.waitFor(() => expect(screen.getByRole("link", { name: "목록으로" })).toHaveAttribute("href", "/intranet/notices"));
    // 수정 화면도 공지로 열리도록 카테고리를 넘긴다
    expect(screen.getByRole("link", { name: "수정" })).toHaveAttribute("href", "/board/5/edit?category=notice");
  });

  it("인트라넷 게시판 글은 게시판 목록으로 돌아간다", async () => {
    renderAt("/board/5", BOARD_CATEGORY);
    await screen.findByText("글 제목");
    await vi.waitFor(() => expect(api.apiJson).toHaveBeenCalledWith("/categories"));
    expect(screen.getByRole("link", { name: "목록으로" })).toHaveAttribute("href", "/board");
  });

  it("공개 사이트(/notices/:id)에서 연 공지는 공개 공지 목록으로 돌아간다", async () => {
    renderAt("/notices/5", NOTICE_CATEGORY);
    await screen.findByText("글 제목");
    await vi.waitFor(() => expect(screen.getByRole("link", { name: "목록으로" })).toHaveAttribute("href", "/notices"));
  });
});

describe("PostDetailPage 본문 링크", () => {
  beforeEach(() => vi.clearAllMocks());

  it("본문 속 주소는 링크로 그린다 (우리 사이트 주소는 앱 안 이동)", async () => {
    api.apiJson.mockImplementation((url: string) => {
      if (url === "/posts/5") return Promise.resolve({ ...post(BOARD_CATEGORY), content: "참고 https://example.com/a 와 http://localhost:3000/board/7 입니다" });
      if (url === "/categories") return Promise.resolve([{ id: NOTICE_CATEGORY, slug: "notice" }, { id: BOARD_CATEGORY, slug: "employee-board" }]);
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
      if (url === "/categories") return Promise.resolve([{ id: NOTICE_CATEGORY, slug: "notice" }, { id: BOARD_CATEGORY, slug: "employee-board" }]);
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
      if (url === "/categories") return Promise.resolve([{ id: NOTICE_CATEGORY, slug: "notice" }, { id: BOARD_CATEGORY, slug: "employee-board" }]);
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
