// 계정 관리 목록의 등급 분류·배치. 권한은 회원 < 직원 < 팀장 < 관리자 순이고, 가진 권한 중 가장 높은 것이 그 계정의 등급이다.
export type RoleTier = "admin" | "manager" | "employee" | "member";

export const TIER_ORDER: RoleTier[] = ["admin", "manager", "employee", "member"];
export const TIER_LABEL: Record<RoleTier, string> = { admin: "관리자", manager: "팀장", employee: "직원", member: "회원" };

export function roleTier(roles: string[]): RoleTier {
  if (roles.includes("ROLE_ADMIN")) return "admin";
  if (roles.includes("ROLE_MANAGER")) return "manager";
  if (roles.includes("ROLE_EMPLOYEE")) return "employee";
  return "member";
}

// 목록 기본 배치는 관리자 → 팀장 → 직원 → 회원 순. 같은 등급 안에서는 서버가 준 순서를 유지한다.
// 드롭다운으로 한 등급만 골라 볼 수도 있다.
export function arrangeUsers<T extends { roles: string[] }>(users: T[], tier: RoleTier | "all"): T[] {
  const filtered = tier === "all" ? users : users.filter((u) => roleTier(u.roles) === tier);
  return [...filtered].sort((a, b) => TIER_ORDER.indexOf(roleTier(a.roles)) - TIER_ORDER.indexOf(roleTier(b.roles)));
}
