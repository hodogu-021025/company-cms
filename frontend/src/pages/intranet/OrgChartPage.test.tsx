import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Organization } from "../../api/departments";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: { userId: 2, username: "me", roles: ["ROLE_EMPLOYEE"] }, loading: false }) }));

const api = vi.hoisted(() => ({ fetchOrganization: vi.fn() }));
vi.mock("../../api/departments", async (importOriginal) => ({ ...(await importOriginal<typeof import("../../api/departments")>()), ...api }));

import { OrgChartPage } from "./OrgChartPage";

const org: Organization = {
  departments: [
    { id: 1, name: "개발팀", members: [{ id: 1, username: "lead", fullName: "박팀장", email: "", phoneNumber: null, manager: true, admin: false, online: false, lastSeenAt: null }] },
    { id: 2, name: "영업팀", members: [] },
    { id: 3, name: "경영진", members: [{ id: 9, username: "admin", fullName: "홍대표", email: "", phoneNumber: null, manager: false, admin: true, online: false, lastSeenAt: null }] },
  ],
  unassigned: [{ id: 5, username: "new", fullName: "신입", email: "", phoneNumber: null, manager: false, admin: false, online: false, lastSeenAt: null }],
};

describe("OrgChartPage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("경영진(관리자가 속한 부서)이 맨 위, 나머지 부서가 아래에 오고 미배정 직원은 그리지 않는다", async () => {
    api.fetchOrganization.mockResolvedValue(org);
    render(<OrgChartPage />);
    expect(await screen.findByText("3개 부서 · 2명")).toBeInTheDocument();
    const sections = screen.getAllByRole("region").map((s) => s.getAttribute("aria-label"));
    expect(sections).toEqual(["경영진 부서", "개발팀 부서", "영업팀 부서"]);
    expect(within(screen.getByLabelText("경영진 부서")).getByText("홍대표")).toBeInTheDocument();
    expect(within(screen.getByLabelText("개발팀 부서")).getByText("박팀장")).toBeInTheDocument();
    expect(within(screen.getByLabelText("영업팀 부서")).getByText("구성원이 없습니다.")).toBeInTheDocument();
    expect(screen.queryByLabelText("부서 미배정")).toBeNull();
    expect(screen.queryByText("신입")).toBeNull();
  });
});
