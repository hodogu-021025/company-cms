import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../components/Header", () => ({ Header: () => null }));
vi.mock("../components/LogoLoader", () => ({ LogoLoader: () => null }));
const auth = vi.hoisted(() => ({ user: null as null | { userId: number } }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user, loading: false }) }));
const api = vi.hoisted(() => ({ fetchMyApplications: vi.fn() }));
vi.mock("../api/careers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/careers")>();
  return { ...actual, fetchMyApplications: api.fetchMyApplications };
});

import { MyApplicationsPage } from "./MyApplicationsPage";

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/careers/applications"]}>
      <MyApplicationsPage />
    </MemoryRouter>,
  );
}

describe("MyApplicationsPage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("검사에서 떨어진 지원서는 불합격 사유가 있는 검사 화면으로 이어지고, 못 읽으면 다시 시도할 수 있다", async () => {
    auth.user = { userId: 7 };
    api.fetchMyApplications.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce([
      { id: 4, postingGroup: "develop", postingId: "backend-engineer", postingTitle: "백엔드 개발자 (Spring Boot)", postingDeadline: null, originalFilename: "cv.pdf", status: "TEST_FAILED", createdAt: "2026-09-24T09:00:00" },
    ]);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    const list = await screen.findByRole("list", { name: "내 지원서" });
    expect(within(list).getByRole("link")).toHaveAttribute("href", "/careers/applications/4/test");
  });

  it("로그인 전에는 안내와 로그인 링크만 보이고 목록을 읽지 않는다", () => {
    auth.user = null;
    renderPage();
    expect(screen.getByText("로그인 후 이용할 수 있습니다.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "로그인하러 가기" })).toHaveAttribute("href", "/login");
    expect(api.fetchMyApplications).not.toHaveBeenCalled();
  });

  it("내 지원서를 받은 순서 그대로 상태와 함께 보여주고 공고로 이어진다", async () => {
    auth.user = { userId: 7 };
    api.fetchMyApplications.mockResolvedValue([
      { id: 3, postingGroup: "business", postingId: "partnership-marketing", postingTitle: "제휴·마케팅 담당자", postingDeadline: "2026-10-20", originalFilename: "cv.pdf", status: "TEST_IN_PROGRESS", createdAt: "2026-09-24T09:00:00" },
      { id: 2, postingGroup: "develop", postingId: "backend-engineer", postingTitle: "백엔드 개발자 (Spring Boot)", postingDeadline: null, originalFilename: "이력서.pdf", status: "RECEIVED", createdAt: "2026-09-20T10:00:00" },
      { id: 1, postingGroup: "operate", postingId: "cs-manager", postingTitle: "고객지원 매니저", postingDeadline: null, originalFilename: "resume.docx", status: "REJECTED", createdAt: "2026-09-10T09:00:00" },
    ]);
    renderPage();
    const list = await screen.findByRole("list", { name: "내 지원서" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    // 검사 중이면 검사 화면으로 이어진다
    expect(within(items[0]).getByText("검사 중")).toBeInTheDocument();
    expect(within(items[0]).getByRole("link")).toHaveAttribute("href", "/careers/applications/3/test");
    expect(within(items[0]).getByText(/적성검사 진행 중 · 검사 화면으로/)).toBeInTheDocument();
    items.shift();
    expect(within(items[0]).getByText("백엔드 개발자 (Spring Boot)")).toBeInTheDocument();
    // 접수된 지원서는 결과 메일 전까지 "검토 중"
    expect(within(items[0]).getByText("검토 중")).toBeInTheDocument();
    expect(within(items[0]).getByRole("link")).toHaveAttribute("href", "/careers/develop/backend-engineer");
    expect(within(items[0]).getByText(/이력서: 이력서\.pdf/)).toBeInTheDocument();
    expect(within(items[1]).getByText("불합격")).toBeInTheDocument();
  });

  it("우측 상단 정렬 드롭다운으로 오래된순·상태순으로 바꿀 수 있다", async () => {
    auth.user = { userId: 7 };
    api.fetchMyApplications.mockResolvedValue([
      { id: 2, postingGroup: "develop", postingId: "backend-engineer", postingTitle: "백엔드 개발자 (Spring Boot)", postingDeadline: null, originalFilename: "a.pdf", status: "RECEIVED", createdAt: "2026-09-20T10:00:00" },
      { id: 3, postingGroup: "business", postingId: "partnership-marketing", postingTitle: "제휴·마케팅 담당자", postingDeadline: null, originalFilename: "b.pdf", status: "TEST_IN_PROGRESS", createdAt: "2026-09-24T09:00:00" },
      { id: 1, postingGroup: "operate", postingId: "cs-manager", postingTitle: "고객지원 매니저", postingDeadline: null, originalFilename: "c.pdf", status: "REJECTED", createdAt: "2026-09-10T09:00:00" },
    ]);
    renderPage();
    const list = await screen.findByRole("list", { name: "내 지원서" });
    const titles = () => within(list).getAllByRole("listitem").map((li) => within(li).getByRole("link").querySelector("strong")?.textContent);
    // 기본은 최신순
    expect(titles()).toEqual(["제휴·마케팅 담당자", "백엔드 개발자 (Spring Boot)", "고객지원 매니저"]);
    const sortMenu = screen.getByRole("combobox", { name: "정렬" });
    await userEvent.click(sortMenu);
    await userEvent.click(screen.getByRole("option", { name: "오래된순" }));
    expect(titles()).toEqual(["고객지원 매니저", "백엔드 개발자 (Spring Boot)", "제휴·마케팅 담당자"]);
    await userEvent.click(sortMenu);
    await userEvent.click(screen.getByRole("option", { name: "상태순" }));
    expect(titles()).toEqual(["제휴·마케팅 담당자", "백엔드 개발자 (Spring Boot)", "고객지원 매니저"]);
    await userEvent.click(sortMenu);
    expect(screen.queryByRole("option", { name: "공고명순" })).toBeNull();
    await userEvent.keyboard("{Escape}");
  });

  it("지원서가 없으면 채용공고로 안내한다", async () => {
    auth.user = { userId: 7 };
    api.fetchMyApplications.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText("접수한 지원서가 없습니다.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "채용공고 보기" })).toHaveAttribute("href", "/careers");
  });
});
