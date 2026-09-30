import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
    { id: 1, name: "개발팀", members: [{ id: 1, fullName: "박팀장", email: "", phoneNumber: null, manager: true, admin: false, online: false, lastSeenAt: null, inactive: false }] },
    { id: 2, name: "영업팀", members: [] },
    { id: 3, name: "경영진", members: [{ id: 9, fullName: "홍대표", email: "", phoneNumber: null, manager: false, admin: true, online: false, lastSeenAt: null, inactive: false }] },
  ],
  unassigned: [{ id: 5, fullName: "신입", email: "", phoneNumber: null, manager: false, admin: false, online: false, lastSeenAt: null, inactive: false }],
};

describe("OrgChartPage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("'경영진' 부서가 맨 위, 나머지 부서가 아래에 오고 미배정 직원은 그리지 않는다", async () => {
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

  it("관리자가 있는 부서라도 이름이 '경영진'이 아니면 맨 위로 올리지 않는다", async () => {
    const devWithAdmin = {
      ...org,
      departments: org.departments.map((d) =>
        d.name === "개발팀" ? { ...d, members: [...d.members, { ...d.members[0], id: 7, fullName: "관리자겸개발자", manager: false, admin: true }] } : d,
      ),
    };
    api.fetchOrganization.mockResolvedValue(devWithAdmin);
    render(<OrgChartPage />);
    await screen.findByText("관리자겸개발자");
    expect(screen.getAllByRole("region").map((s) => s.getAttribute("aria-label"))).toEqual(["경영진 부서", "개발팀 부서", "영업팀 부서"]);
    // 맨 위(넓은 칸)는 경영진 하나뿐
    expect(screen.getByLabelText("경영진 부서").style.borderColor).toBe("var(--color-primary)");
    expect(screen.getByLabelText("개발팀 부서").style.borderColor).not.toBe("var(--color-primary)");
  });

  it("불러오지 못하면 다시 시도 버튼으로 다시 읽는다", async () => {
    api.fetchOrganization.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(org);
    render(<OrgChartPage />);
    expect(await screen.findByText("조직도를 불러오지 못했습니다.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText("3개 부서 · 2명")).toBeInTheDocument();
    expect(screen.queryByText("조직도를 불러오지 못했습니다.")).toBeNull();
  });
});
