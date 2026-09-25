import { render, screen, within } from "@testing-library/react";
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
      { id: 3, postingGroup: "business", postingId: "partnership-marketing", postingTitle: "제휴·마케팅 담당자", postingDeadline: "2026-10-20", originalFilename: "cv.pdf", status: "TEST_PENDING", createdAt: "2026-09-24T09:00:00" },
      { id: 2, postingGroup: "develop", postingId: "backend-engineer", postingTitle: "백엔드 개발자 (Spring Boot)", postingDeadline: null, originalFilename: "이력서.pdf", status: "REVIEWING", createdAt: "2026-09-20T10:00:00" },
      { id: 1, postingGroup: "operate", postingId: "cs-manager", postingTitle: "고객지원 매니저", postingDeadline: null, originalFilename: "resume.docx", status: "REJECTED", createdAt: "2026-09-10T09:00:00" },
    ]);
    renderPage();
    const list = await screen.findByRole("list", { name: "내 지원서" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    // 적성검사 전이면 검사 화면으로 이어지고 기한을 알려 준다
    expect(within(items[0]).getByText("검사 대기")).toBeInTheDocument();
    expect(within(items[0]).getByRole("link")).toHaveAttribute("href", "/careers/applications/3/test");
    expect(within(items[0]).getByText(/적성검사를 통과해야 최종 제출됩니다 \(기한 2026\.10\.20\)/)).toBeInTheDocument();
    items.shift();
    expect(within(items[0]).getByText("백엔드 개발자 (Spring Boot)")).toBeInTheDocument();
    expect(within(items[0]).getByText("검토 중")).toBeInTheDocument();
    expect(within(items[0]).getByRole("link")).toHaveAttribute("href", "/careers/develop/backend-engineer");
    expect(within(items[0]).getByText(/이력서: 이력서\.pdf/)).toBeInTheDocument();
    expect(within(items[1]).getByText("불합격")).toBeInTheDocument();
  });

  it("지원서가 없으면 채용공고로 안내한다", async () => {
    auth.user = { userId: 7 };
    api.fetchMyApplications.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText("접수한 지원서가 없습니다.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "채용공고 보기" })).toHaveAttribute("href", "/careers");
  });
});
