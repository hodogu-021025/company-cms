import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DepartmentGroup } from "../../api/departments";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: { userId: 2, username: "me", roles: ["ROLE_EMPLOYEE"] }, loading: false }) }));

const api = vi.hoisted(() => ({ fetchMyDepartment: vi.fn() }));
vi.mock("../../api/departments", async (importOriginal) => ({ ...(await importOriginal<typeof import("../../api/departments")>()), ...api }));

import { MyDepartmentPage } from "./MyDepartmentPage";

const group: DepartmentGroup = {
  id: 1,
  name: "개발팀",
  members: [
    { id: 1, fullName: "박팀장", email: "lead@x.com", phoneNumber: "010-1111-2222", manager: true, admin: false, online: true, lastSeenAt: new Date().toISOString(), inactive: false },
    { id: 2, fullName: "김직원", email: "me@x.com", phoneNumber: null, manager: false, admin: false, online: false, lastSeenAt: null, inactive: false },
  ],
};

describe("MyDepartmentPage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("내 부서 이름과 구성원(팀장 배지·접속 상태·나 표시)을 보여준다", async () => {
    api.fetchMyDepartment.mockResolvedValue(group);
    render(<MyDepartmentPage />);
    expect(await screen.findByRole("heading", { name: "개발팀" })).toBeInTheDocument();
    expect(screen.getByText("2명")).toBeInTheDocument();
    const lead = screen.getByText("박팀장").closest("li")!;
    expect(within(lead).getByText("팀장")).toBeInTheDocument();
    expect(within(lead).getByText("온라인")).toBeInTheDocument();
    expect(within(lead).getByRole("link", { name: "lead@x.com" })).toHaveAttribute("href", "mailto:lead@x.com");
    expect(within(lead).getByRole("link", { name: "010-1111-2222" })).toHaveAttribute("href", "tel:010-1111-2222");
    const me = screen.getByText("김직원").closest("li")!;
    expect(within(me).getByText("(나)")).toBeInTheDocument();
    expect(within(me).getByText("접속 기록 없음")).toBeInTheDocument();
    expect(within(me).queryByRole("link", { name: /^tel:/ })).toBeNull(); // 전화번호가 없으면 줄이 빠진다
  });

  it("부서가 없으면 안내를 보여준다", async () => {
    api.fetchMyDepartment.mockResolvedValue(null);
    render(<MyDepartmentPage />);
    expect(await screen.findByText(/아직 배정된 부서가 없습니다/)).toBeInTheDocument();
    expect(screen.getByText(/관리자가 부서 관리에서 부서를 배정하면/)).toBeInTheDocument();
  });

  it("불러오지 못하면 다시 시도 버튼으로 다시 읽는다", async () => {
    api.fetchMyDepartment.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(null);
    render(<MyDepartmentPage />);
    expect(await screen.findByText("부서 정보를 불러오지 못했습니다.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText(/아직 배정된 부서가 없습니다/)).toBeInTheDocument();
  });
});
