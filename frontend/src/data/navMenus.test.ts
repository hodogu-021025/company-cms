import { describe, expect, it } from "vitest";
import { adminMenusFor, ADMIN_MENUS, adminPath, isAdminPathActive, isIntranetPath, isStaffWorkPath } from "./navMenus";

describe("관리 메뉴 항목", () => {
  it("관리자는 전부, 직원은 문의 관리만, 회원·비로그인은 없다", () => {
    expect(adminMenusFor(["ROLE_ADMIN"]).map((m) => m.label)).toEqual(["계정 관리", "부서 관리", "공휴일 관리", "문의 관리", "챗봇 관리", "결제 관리", "통계"]);
    expect(adminMenusFor(["ROLE_EMPLOYEE"]).map((m) => m.label)).toEqual(["문의 관리"]);
    expect(adminMenusFor(["ROLE_MEMBER"])).toEqual([]);
    expect(adminMenusFor(undefined)).toEqual([]);
  });
});

describe("관리 메뉴 경로", () => {
  it("인트라넷 안에서는 /intranet 아래 경로로, 밖에서는 원래 경로로 간다", () => {
    expect(adminPath("/admin/users", true)).toBe("/intranet/admin/users");
    expect(adminPath("/admin/users", false)).toBe("/admin/users");
  });

  it("인트라넷 관리 경로도 인트라넷 화면으로 인식된다", () => {
    for (const item of ADMIN_MENUS) {
      expect(isIntranetPath(adminPath(item.to, true))).toBe(true);
      expect(isIntranetPath(adminPath(item.to, false))).toBe(false);
    }
  });

  it("현재 경로가 어느 모드의 관리 메뉴든 활성으로 본다", () => {
    expect(isAdminPathActive("/admin/users", "/admin/users")).toBe(true);
    expect(isAdminPathActive("/intranet/admin/users", "/admin/users")).toBe(true);
    expect(isAdminPathActive("/intranet/admin/users-x", "/admin/users")).toBe(false);
    expect(isAdminPathActive("/admin/inquiries", "/admin/users")).toBe(false);
  });
});

describe("isStaffWorkPath", () => {
  it("인트라넷과 관리 화면은 직원 업무 화면이라 고객용 떠 있는 버튼을 숨긴다", () => {
    expect(isStaffWorkPath("/intranet/notices")).toBe(true);
    expect(isStaffWorkPath("/board/3")).toBe(true);
    expect(isStaffWorkPath("/admin/users")).toBe(true);
    expect(isStaffWorkPath("/admin")).toBe(true);
    expect(isStaffWorkPath("/")).toBe(false);
    expect(isStaffWorkPath("/administrator")).toBe(false);
    expect(isStaffWorkPath("/pricing")).toBe(false);
  });
});
