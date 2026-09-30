import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
const auth = vi.hoisted(() => ({ user: null as null | { userId: number; roles: string[] } }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));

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
    // 공지는 드롭다운(관리 메뉴와 같은 카드형): 공지(기본) / 중요 / 이벤트
    const select = screen.getByRole("combobox", { name: "카테고리" });
    expect(select).toHaveTextContent("공지");
    expect(screen.queryByRole("radio", { name: "중요" })).toBeNull();
    await userEvent.click(select);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["공지", "중요", "이벤트"]);
    await userEvent.click(screen.getByRole("option", { name: "중요" }));
    expect(select).toHaveTextContent("중요");
    expect(screen.queryByRole("listbox")).toBeNull(); // 고르면 닫힌다
    await userEvent.type(screen.getByLabelText("제목 *"), "서버 점검");
    await userEvent.type(screen.getByLabelText("내용 *"), "내용");
    await userEvent.click(screen.getByRole("button", { name: "등록" }));

    const call = api.apiJson.mock.calls.find(([url, init]) => url === "/posts" && init?.method === "POST");
    expect(call).toBeDefined();
    expect(JSON.parse(call![1].body as string)).toMatchObject({ categoryId: 3, title: "서버 점검", tag: "IMPORTANT" });
  });

  it("게시글 작성도 같은 드롭다운으로 일반게시판·익명게시판 중 고른다 (기본 일반게시판)", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    renderAt("/board/new");
    const select = screen.getByRole("combobox", { name: "카테고리" });
    expect(select).toHaveTextContent("일반게시판");
    await userEvent.click(select);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["일반게시판", "익명게시판"]);
    await userEvent.click(screen.getByRole("option", { name: "익명게시판" }));
    expect(select).toHaveTextContent("익명게시판");
  });
});

describe("PostWritePage 첨부파일", () => {
  const calls = () => api.apiJson.mock.calls as [string, RequestInit | undefined][];

  beforeEach(() => {
    vi.clearAllMocks();
    api.apiJson.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/categories") return Promise.resolve([{ id: 4, slug: "employee-board" }]);
      if (url === "/posts" && init?.method === "POST") return Promise.resolve({ postId: 9 });
      if (url === "/posts/9/attachments") return Promise.resolve(undefined);
      return Promise.reject(new Error(`unexpected ${url}`));
    });
  });

  it("첨부는 글 하나에 10개까지만 받고, 넘치면 알려 준다", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    renderAt("/board/new");
    const files = Array.from({ length: 11 }, (_, i) => new File([String(i)], `f${i}.pdf`, { type: "application/pdf" }));
    await userEvent.upload(screen.getByLabelText("첨부파일 파일"), files);
    expect(screen.getAllByText(/^f\d+\.pdf \(/)).toHaveLength(10);
    expect(screen.getByText("첨부파일은 글 하나에 10개까지 올릴 수 있습니다.")).toBeInTheDocument();
  });

  it("본문 칸은 2만 자까지이고 글자 수를 보여 준다", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    renderAt("/board/new");
    const content = screen.getByLabelText("내용 *");
    expect(content).toHaveAttribute("maxLength", "20000");
    await userEvent.type(content, "안녕");
    expect(screen.getByText("2 / 20,000자")).toBeInTheDocument();
  });

  it("새 글은 파일을 골라 두었다가 등록 직후 차례로 올린다 (제거한 파일은 빼고)", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    renderAt("/board/new");
    // 문의 작성과 같은 첨부 양식(끌어다 놓기 상자 + 숨은 파일 입력)
    expect(screen.getByRole("button", { name: "첨부파일 선택" })).toBeInTheDocument();
    const picker = screen.getByLabelText("첨부파일 파일");
    const a = new File(["a"], "a.png", { type: "image/png" });
    const b = new File(["bb"], "b.pdf", { type: "application/pdf" });
    await userEvent.upload(picker, [a, b]);
    // 같은 파일을 다시 골라도 한 번만 남는다
    await userEvent.upload(picker, [a]);
    expect(screen.getAllByText(/^(a\.png|b\.pdf) \(/)).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "a.png 삭제" }));
    expect(screen.queryByText(/^a\.png/)).toBeNull();

    await userEvent.type(screen.getByLabelText("제목 *"), "첨부 글");
    await userEvent.type(screen.getByLabelText("내용 *"), "내용");
    await userEvent.click(screen.getByRole("button", { name: "등록" }));

    const uploads = calls().filter(([url]) => url === "/posts/9/attachments");
    expect(uploads).toHaveLength(1);
    const body = uploads[0][1]?.body as FormData;
    expect((body.get("file") as File).name).toBe("b.pdf");
    // 글 등록이 첨부보다 먼저다
    const order = calls().map(([url]) => url);
    expect(order.indexOf("/posts")).toBeLessThan(order.indexOf("/posts/9/attachments"));
  });

  it("첨부가 실패하면 글은 남기고 수정 화면으로 보내 다시 올리게 한다", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    api.apiJson.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/categories") return Promise.resolve([{ id: 4, slug: "employee-board" }]);
      if (url === "/posts" && init?.method === "POST") return Promise.resolve({ postId: 9 });
      if (url === "/posts/9/attachments") return Promise.reject(new Error("저장소 오류"));
      if (url === "/posts/9") return Promise.resolve({ id: 9, title: "첨부 글", tag: "GENERAL", content: "내용", summary: null, categoryId: 4, categoryName: "게시판", authorId: 1, authorName: "나", status: "PUBLISHED", viewCount: 0, attachments: [], createdAt: "", updatedAt: "" });
      return Promise.reject(new Error(`unexpected ${url}`));
    });
    renderAt("/board/new");
    await userEvent.upload(screen.getByLabelText("첨부파일 파일"), new File(["x"], "x.zip"));
    await userEvent.type(screen.getByLabelText("제목 *"), "첨부 글");
    await userEvent.type(screen.getByLabelText("내용 *"), "내용");
    await userEvent.click(screen.getByRole("button", { name: "등록" }));

    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("게시글 수정");
    expect(screen.getByText(/글은 등록됐지만 첨부 1개를 올리지 못했습니다 \(x\.zip\)/)).toBeInTheDocument();
  });
});

describe("PostWritePage 탭에서 넘어온 말머리", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.apiJson.mockReturnValue(new Promise(() => {}));
  });

  it("?tag=ANONYMOUS 로 들어오면 익명게시판이 미리 골라지고, 공지 화면에는 게시판 말머리를 넘겨도 무시한다", () => {
    const first = renderAt("/board/new?tag=ANONYMOUS");
    expect(screen.getByRole("combobox", { name: "카테고리" })).toHaveTextContent("익명게시판");
    first.unmount();
    renderAt("/board/new?category=notice&tag=ANONYMOUS");
    expect(screen.getByRole("combobox", { name: "카테고리" })).toHaveTextContent("공지");
  });
});

// 공지 범위: 전체 공지(기본)와 팀 공지. 관리자는 조직도의 모든 부서 중에서, 직원은 본인 부서만 고를 수 있다
describe("PostWritePage 공지 범위", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.apiJson.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/categories") return Promise.resolve([{ id: 3, name: "공지사항", slug: "notice", accessLevel: "PUBLIC" }]);
      if (url === "/intranet/departments/organization") return Promise.resolve({ departments: [{ id: 1, name: "플랫폼개발팀", members: [] }, { id: 2, name: "영업팀", members: [] }], unassigned: [] });
      if (url === "/intranet/departments/mine") return Promise.resolve({ id: 1, name: "플랫폼개발팀", members: [] });
      if (url === "/posts" && init?.method === "POST") return Promise.resolve({ postId: 9 });
      return Promise.reject(new Error(`unexpected ${url}`));
    });
  });

  it("관리자는 모든 부서 중 고르고, 팀 공지를 고르면 team 을 함께 보낸다", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    auth.user = { userId: 1, roles: ["ROLE_ADMIN"] };
    renderAt("/board/new?category=notice");
    const scope = await screen.findByRole("combobox", { name: "공지 범위" });
    expect(scope).toHaveTextContent("전체 공지");
    await userEvent.click(scope);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["전체 공지", "팀 공지 · 플랫폼개발팀", "팀 공지 · 영업팀"]);
    await userEvent.click(screen.getByRole("option", { name: "팀 공지 · 영업팀" }));
    expect(screen.getByText(/영업팀 직원과 관리자만 볼 수 있고/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("제목 *"), "팀 회의");
    await userEvent.type(screen.getByLabelText("내용 *"), "내용");
    await userEvent.click(screen.getByRole("button", { name: "등록" }));
    const call = api.apiJson.mock.calls.find(([url, init]) => url === "/posts" && init?.method === "POST");
    expect(JSON.parse(call![1].body as string)).toMatchObject({ categoryId: 3, title: "팀 회의", team: "영업팀" });
  });

  it("직원은 본인 부서만 고를 수 있고, 전체 공지로 두면 team 은 null 이다", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    auth.user = { userId: 2, roles: ["ROLE_EMPLOYEE"] };
    renderAt("/board/new?category=notice");
    const scope = await screen.findByRole("combobox", { name: "공지 범위" });
    await userEvent.click(scope);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["전체 공지", "팀 공지 · 플랫폼개발팀"]);
    await userEvent.click(screen.getByRole("option", { name: "전체 공지" }));
    await userEvent.type(screen.getByLabelText("제목 *"), "전체");
    await userEvent.type(screen.getByLabelText("내용 *"), "내용");
    await userEvent.click(screen.getByRole("button", { name: "등록" }));
    const call = api.apiJson.mock.calls.find(([url, init]) => url === "/posts" && init?.method === "POST");
    expect(JSON.parse(call![1].body as string)).toMatchObject({ team: null });
  });

  it("게시판 글쓰기에는 공지 범위가 없다", () => {
    auth.user = { userId: 2, roles: ["ROLE_EMPLOYEE"] };
    renderAt("/board/new");
    expect(screen.queryByRole("combobox", { name: "공지 범위" })).toBeNull();
  });
});
