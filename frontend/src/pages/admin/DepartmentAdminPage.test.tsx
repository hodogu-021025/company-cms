import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Organization } from "../../api/departments";

vi.mock("../../components/Header", () => ({ Header: () => null }));
vi.mock("../../components/LogoLoader", () => ({ LogoLoader: () => null }));

const api = vi.hoisted(() => ({
  fetchAdminOrganization: vi.fn(),
  createDepartment: vi.fn(),
  renameDepartment: vi.fn(),
  deleteDepartment: vi.fn(),
  assignDepartment: vi.fn(),
}));
vi.mock("../../api/departments", async (importOriginal) => ({ ...(await importOriginal<typeof import("../../api/departments")>()), ...api }));
const client = vi.hoisted(() => ({ apiJson: vi.fn() }));
vi.mock("../../api/client", async (importOriginal) => ({ ...(await importOriginal<typeof import("../../api/client")>()), ...client }));

import { DepartmentAdminPage } from "./DepartmentAdminPage";

const org: Organization = {
  departments: [
    { id: 1, name: "개발팀", members: [{ id: 3, fullName: "김직원", email: "", phoneNumber: null, manager: false, admin: false, online: false, lastSeenAt: null, inactive: false }] },
    { id: 2, name: "영업팀", members: [] },
  ],
  unassigned: [],
};
const users = [
  { id: 3, username: "emp", fullName: "김직원", email: "", phoneNumber: null, department: "개발팀", status: "ACTIVE", roles: ["ROLE_EMPLOYEE"] },
  { id: 4, username: "lead", fullName: "박팀장", email: "", phoneNumber: null, department: "", status: "ACTIVE", roles: ["ROLE_EMPLOYEE", "ROLE_MANAGER"] },
  { id: 9, username: "cust", fullName: "회원", email: "", phoneNumber: null, department: "", status: "ACTIVE", roles: ["ROLE_MEMBER"] },
];

describe("DepartmentAdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchAdminOrganization.mockResolvedValue(org);
    client.apiJson.mockResolvedValue(users);
    api.createDepartment.mockResolvedValue({ id: 3, name: "인사팀" });
    api.renameDepartment.mockResolvedValue({ id: 2, name: "세일즈팀" });
    api.deleteDepartment.mockResolvedValue(undefined);
    api.assignDepartment.mockResolvedValue(undefined);
  });

  it("부서를 만들고 이름을 바꾸고 빈 부서만 지울 수 있다", async () => {
    render(<DepartmentAdminPage />);
    const list = await screen.findByLabelText("부서 목록");
    await userEvent.type(within(list).getByLabelText("새 부서 이름"), "인사팀");
    await userEvent.click(within(list).getByRole("button", { name: "추가" }));
    expect(api.createDepartment).toHaveBeenCalledWith("인사팀");
    await waitFor(() => expect(api.fetchAdminOrganization).toHaveBeenCalledTimes(2));

    await userEvent.click(within(list).getByRole("button", { name: "영업팀 이름 바꾸기" }));
    const form = within(list).getByRole("form", { name: "영업팀 이름 바꾸기" });
    await userEvent.clear(within(form).getByLabelText("부서 이름"));
    await userEvent.type(within(form).getByLabelText("부서 이름"), "세일즈팀");
    await userEvent.click(within(form).getByRole("button", { name: "저장" }));
    expect(api.renameDepartment).toHaveBeenCalledWith(2, "세일즈팀");

    // 사람이 있는 개발팀은 삭제 버튼이 잠기고, 빈 영업팀은 확인 후 지운다
    expect(within(list).getByRole("button", { name: "개발팀 삭제" })).toBeDisabled();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    await userEvent.click(within(list).getByRole("button", { name: "영업팀 삭제" }));
    expect(api.deleteDepartment).toHaveBeenCalledWith(2);
    confirmSpy.mockRestore();
    // 폼 입력과 드롭다운 조작이 많아 기본 5초로는 다른 파일과 함께 돌 때 모자란다
  }, 15000);

  it("직원 배정 표에는 직원·팀장·관리자만 나오고 부서를 고르면 바로 배정한다", async () => {
    render(<DepartmentAdminPage />);
    const table = await screen.findByLabelText("직원 부서 배정");
    expect(within(table).queryByText("회원")).toBeNull();
    const select = within(table).getByRole("combobox", { name: "박팀장 부서" });
    expect(select).toHaveTextContent("미배정");
    await userEvent.click(select);
    await userEvent.click(screen.getByRole("option", { name: "개발팀" }));
    expect(api.assignDepartment).toHaveBeenCalledWith(4, 1);
    expect(within(table).getByRole("combobox", { name: "김직원 부서" })).toHaveTextContent("개발팀");
    await userEvent.click(within(table).getByRole("combobox", { name: "김직원 부서" }));
    await userEvent.click(screen.getByRole("option", { name: "미배정" }));
    expect(api.assignDepartment).toHaveBeenCalledWith(3, null);
  });

  it("오른쪽 드롭다운으로 부서를 고르면 그 부서 사람만, 미배정을 고르면 부서 없는 사람만 보인다", async () => {
    render(<DepartmentAdminPage />);
    const table = await screen.findByLabelText("직원 부서 배정");
    expect(within(table).getByText("김직원")).toBeInTheDocument();
    expect(within(table).getByText("박팀장")).toBeInTheDocument();

    const pick = async (label: string) => {
      await userEvent.click(within(table).getByRole("combobox", { name: "부서별 보기" }));
      await userEvent.click(screen.getByRole("option", { name: label }));
    };
    await pick("개발팀 (1)");
    expect(within(table).getByText("김직원")).toBeInTheDocument();
    expect(within(table).queryByText("박팀장")).toBeNull();
    expect(within(table).getByText("1명")).toBeInTheDocument();

    await pick("미배정");
    expect(within(table).queryByText("김직원")).toBeNull();
    expect(within(table).getByText("박팀장")).toBeInTheDocument();

    await pick("영업팀 (0)");
    expect(within(table).getByText("해당하는 직원이 없습니다.")).toBeInTheDocument();
  });
});
