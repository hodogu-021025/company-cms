import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: { userId: 1, username: "admin", roles: ["ROLE_ADMIN"] }, loading: false }) }));
const client = vi.hoisted(() => ({ apiJson: vi.fn() }));
vi.mock("../../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/client")>();
  return { ...actual, apiJson: client.apiJson };
});

import { UserAdminPage } from "./UserAdminPage";

const users = [
  { id: 1, username: "admin", fullName: "관리자", email: "a@example.com", phoneNumber: null, department: "경영진", status: "ACTIVE", roles: ["ROLE_ADMIN"] },
  { id: 2, username: "dev", fullName: "개발직원", email: "d@example.com", phoneNumber: null, department: "개발팀", status: "ACTIVE", roles: ["ROLE_EMPLOYEE"] },
  { id: 3, username: "guest", fullName: "회원님", email: "g@example.com", phoneNumber: null, department: "", status: "ACTIVE", roles: ["ROLE_MEMBER"] },
];

const auditPage = {
  content: [{ id: 9, actorName: "관리자(admin)", action: "계정 잠금", target: "개발직원(dev)", detail: null, createdAt: "2026-10-06T10:00:00" }],
  page: 0,
  size: 10,
  totalElements: 1,
  totalPages: 1,
};

describe("UserAdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    client.apiJson.mockImplementation((url: string) =>
      Promise.resolve(url.startsWith("/admin/audit-logs") ? auditPage : users),
    );
  });

  it("관리 기록에 누가·무엇을·누구에게 했는지 최신 순으로 보인다", async () => {
    render(
      <MemoryRouter>
        <UserAdminPage />
      </MemoryRouter>,
    );
    const section = await screen.findByRole("region", { name: "관리 기록" });
    expect(await within(section).findByText("계정 잠금")).toBeInTheDocument();
    expect(within(section).getByText("관리자(admin)")).toBeInTheDocument();
    expect(within(section).getByText("개발직원(dev)")).toBeInTheDocument();
    expect(client.apiJson).toHaveBeenCalledWith("/admin/audit-logs?page=0");
  });

  it("권한별 보기는 다른 관리 화면과 같은 드롭다운이고, 고른 등급의 계정만 보인다", async () => {
    render(
      <MemoryRouter>
        <UserAdminPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("개발직원")).toBeInTheDocument();
    // 브라우저 기본 select 가 아니라 공용 드롭다운(SelectMenu)
    expect(document.querySelector("select")).toBeNull();
    const menu = screen.getByRole("combobox", { name: "권한별 보기" });
    expect(menu).toHaveTextContent("전체");

    await userEvent.click(menu);
    const list = screen.getByRole("listbox", { name: "권한별 보기" });
    expect(within(list).getAllByRole("option").map((o) => o.textContent)).toEqual(["전체", "관리자", "직원", "회원"]);
    await userEvent.click(within(list).getByRole("option", { name: "직원" }));

    expect(screen.getByRole("combobox", { name: "권한별 보기" })).toHaveTextContent("직원");
    expect(screen.getByText("개발직원")).toBeInTheDocument();
    expect(screen.queryByText("회원님")).toBeNull();
  });
});
