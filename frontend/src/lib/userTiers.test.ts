import { describe, expect, it } from "vitest";
import { arrangeUsers, roleTier } from "./userTiers";

const users = [
  { id: 1, roles: ["ROLE_MEMBER"] },
  { id: 2, roles: ["ROLE_EMPLOYEE"] },
  { id: 3, roles: ["ROLE_ADMIN", "ROLE_EMPLOYEE"] },
  { id: 4, roles: ["ROLE_MEMBER"] },
  { id: 5, roles: ["ROLE_ADMIN"] },
  { id: 6, roles: ["ROLE_MEMBER", "ROLE_EMPLOYEE", "ROLE_MANAGER"] },
];

describe("계정 관리 목록 배치", () => {
  it("가진 권한 중 가장 높은 것이 등급이다 (회원 < 직원 < 팀장 < 관리자)", () => {
    expect(roleTier(["ROLE_ADMIN", "ROLE_EMPLOYEE", "ROLE_MANAGER"])).toBe("admin");
    expect(roleTier(["ROLE_EMPLOYEE", "ROLE_MANAGER"])).toBe("manager");
    expect(roleTier(["ROLE_MEMBER", "ROLE_EMPLOYEE"])).toBe("employee");
    expect(roleTier(["ROLE_MEMBER"])).toBe("member");
    expect(roleTier([])).toBe("member");
  });

  it("기본 배치는 관리자 → 팀장 → 직원 → 회원 순이고 같은 등급은 원래 순서를 지킨다", () => {
    expect(arrangeUsers(users, "all").map((u) => u.id)).toEqual([3, 5, 6, 2, 1, 4]);
  });

  it("드롭다운으로 고른 등급만 보여준다", () => {
    expect(arrangeUsers(users, "admin").map((u) => u.id)).toEqual([3, 5]);
    expect(arrangeUsers(users, "manager").map((u) => u.id)).toEqual([6]);
    expect(arrangeUsers(users, "employee").map((u) => u.id)).toEqual([2]);
    expect(arrangeUsers(users, "member").map((u) => u.id)).toEqual([1, 4]);
  });
});
