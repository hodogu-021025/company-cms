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
    expect(within(list).getAllByRole("option").map((o) => o.textContent)).toEqual(["전체", "관리자", "팀장", "직원", "회원"]);
    await userEvent.click(within(list).getByRole("option", { name: "직원" }));

    expect(screen.getByRole("combobox", { name: "권한별 보기" })).toHaveTextContent("직원");
    expect(screen.getByText("개발직원")).toBeInTheDocument();
    expect(screen.queryByText("회원님")).toBeNull();
  });

  it("계정이 10명을 넘으면 10명씩 나눠 보여 주고, 권한별 보기를 바꾸면 첫 페이지로 돌아간다", async () => {
    const many = Array.from({ length: 23 }, (_, i) => ({
      id: 100 + i,
      username: `member${String(i).padStart(2, "0")}`,
      fullName: `회원${String(i).padStart(2, "0")}`,
      email: `m${i}@example.com`,
      phoneNumber: null,
      department: "",
      status: "ACTIVE",
      roles: ["ROLE_MEMBER"],
    }));
    client.apiJson.mockImplementation((url: string) => Promise.resolve(url.startsWith("/admin/audit-logs") ? auditPage : [...users, ...many]));
    render(
      <MemoryRouter>
        <UserAdminPage />
      </MemoryRouter>,
    );
    const table = (await screen.findAllByRole("table"))[0];
    // 머리줄 1 + 계정 10
    expect(within(table).getAllByRole("row")).toHaveLength(11);
    const nav = screen.getAllByRole("navigation", { name: "페이지 이동" })[0];
    expect(within(nav).getByRole("button", { name: "3" })).toBeInTheDocument();

    await userEvent.click(within(nav).getByRole("button", { name: "3" }));
    // 26명 중 마지막 페이지는 6명
    expect(within(screen.getAllByRole("table")[0]).getAllByRole("row")).toHaveLength(7);

    await userEvent.click(screen.getByRole("combobox", { name: "권한별 보기" }));
    await userEvent.click(within(screen.getByRole("listbox", { name: "권한별 보기" })).getByRole("option", { name: "직원" }));
    expect(within(screen.getAllByRole("table")[0]).getAllByRole("row")).toHaveLength(2);
    expect(screen.getByText("개발직원")).toBeInTheDocument();
  });

  it("관리 기록이 없거나 고른 등급의 계정이 없으면 빈 카드로 알린다", async () => {
    client.apiJson.mockImplementation((url: string) =>
      Promise.resolve(url.startsWith("/admin/audit-logs") ? { ...auditPage, content: [], totalElements: 0, totalPages: 0 } : users.slice(0, 2)),
    );
    render(
      <MemoryRouter>
        <UserAdminPage />
      </MemoryRouter>,
    );
    const section = await screen.findByRole("region", { name: "관리 기록" });
    expect(await within(section).findByRole("status")).toHaveTextContent("아직 기록이 없습니다.");

    await userEvent.click(screen.getByRole("combobox", { name: "권한별 보기" }));
    await userEvent.click(within(screen.getByRole("listbox", { name: "권한별 보기" })).getByRole("option", { name: "회원" }));
    expect(screen.getByText("회원 계정이 없습니다.")).toBeInTheDocument();
  });

  it("권한은 가진 것 중 가장 높은 하나만 표시한다 (회원 < 직원 < 팀장 < 관리자)", async () => {
    client.apiJson.mockImplementation((url: string) =>
      Promise.resolve(
        url.startsWith("/admin/audit-logs")
          ? auditPage
          : [
              { ...users[0], roles: ["ROLE_MEMBER", "ROLE_EMPLOYEE", "ROLE_ADMIN"] },
              { ...users[1], roles: ["ROLE_MEMBER", "ROLE_EMPLOYEE", "ROLE_MANAGER"] },
              { ...users[2], roles: ["ROLE_MEMBER"] },
            ],
      ),
    );
    render(
      <MemoryRouter>
        <UserAdminPage />
      </MemoryRouter>,
    );
    // 권한 칸은 등급 하나를 보여 주는 드롭다운이다
    expect(await screen.findByRole("combobox", { name: "관리자 권한" })).toHaveTextContent("관리자");
    expect(screen.getByRole("combobox", { name: "개발직원 권한" })).toHaveTextContent("팀장");
    expect(screen.getByRole("combobox", { name: "회원님 권한" })).toHaveTextContent("회원");
    // 예전의 직원·팀장·관리자 부여/회수 버튼은 없다
    expect(screen.queryByRole("button", { name: /부여|회수/ })).toBeNull();
    // 자기 관리자 권한은 내릴 수 없다
    expect(screen.getByRole("combobox", { name: "관리자 권한" })).toBeDisabled();
  });

  it("권한 칸에서 등급을 고르면 바뀌는 내용을 확인받고 한 번에 바꾼다", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(
      <MemoryRouter>
        <UserAdminPage />
      </MemoryRouter>,
    );
    const pick = async () => {
      await userEvent.click(await screen.findByRole("combobox", { name: "개발직원 권한" }));
      await userEvent.click(within(screen.getByRole("listbox", { name: "개발직원 권한" })).getByRole("option", { name: "팀장" }));
    };

    await pick();
    expect(confirm).toHaveBeenLastCalledWith(expect.stringContaining("개발직원(dev) 계정의 권한을 직원 → 팀장(으)로 바꿀까요?"));
    expect(client.apiJson).not.toHaveBeenCalledWith(expect.stringContaining("/tier"), expect.anything());

    await pick();
    expect(client.apiJson).toHaveBeenCalledWith("/admin/users/2/tier", { method: "PUT", body: JSON.stringify({ tier: "MANAGER" }) });
    confirm.mockRestore();
  });

  it("이름·이메일·전화번호를 말풍선 없이 칸마다 펼쳐 보여 준다", async () => {
    client.apiJson.mockImplementation((url: string) =>
      Promise.resolve(url.startsWith("/admin/audit-logs") ? auditPage : [{ ...users[1], phoneNumber: "010-1234-5678" }, users[2]]),
    );
    render(
      <MemoryRouter>
        <UserAdminPage />
      </MemoryRouter>,
    );
    const table = (await screen.findAllByRole("table"))[0];
    expect(within(table).getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["아이디", "이름", "이메일", "전화번호", "부서", "상태", "권한", "관리"]);
    const [dev, guest] = within(table).getAllByRole("row").slice(1);
    expect(within(dev).getAllByRole("cell").slice(1, 4).map((td) => td.textContent)).toEqual(["개발직원", "d@example.com", "010-1234-5678"]);
    expect(within(guest).getAllByRole("cell")[3]).toHaveTextContent("-");
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("이메일 인증을 마친 계정만 아이디 왼쪽에 체크 표시가 붙는다", async () => {
    client.apiJson.mockImplementation((url: string) =>
      Promise.resolve(url.startsWith("/admin/audit-logs") ? auditPage : [{ ...users[1], emailVerified: true }, { ...users[2], emailVerified: false }]),
    );
    render(
      <MemoryRouter>
        <UserAdminPage />
      </MemoryRouter>,
    );
    const table = (await screen.findAllByRole("table"))[0];
    const [dev, guest] = within(table).getAllByRole("row").slice(1);
    const devId = within(dev).getAllByRole("cell")[0];
    expect(within(devId).getByRole("img", { name: "이메일 인증 완료" })).toBeInTheDocument();
    expect(devId).toHaveTextContent("dev");
    expect(within(guest).queryByRole("img", { name: "이메일 인증 완료" })).toBeNull();
  });
});
