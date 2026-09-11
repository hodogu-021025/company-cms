// 계정 관리 목록의 등급 분류·배치. 관리자 권한이 있으면 관리자, 아니면 직원, 둘 다 없으면 회원.
export type RoleTier = "admin" | "employee" | "member";

export const TIER_ORDER: RoleTier[] = ["admin", "employee", "member"];
export const TIER_LABEL: Record<RoleTier, string> = { admin: "관리자", employee: "직원", member: "회원" };

export function roleTier(roles: string[]): RoleTier {
  if (roles.includes("ROLE_ADMIN")) return "admin";
  if (roles.includes("ROLE_EMPLOYEE")) return "employee";
  return "member";
}

// 목록 기본 배치는 관리자 → 직원 → 회원 순. 같은 등급 안에서는 서버가 준 순서를 유지한다.
// 드롭다운으로 한 등급만 골라 볼 수도 있다.
export function arrangeUsers<T extends { roles: string[] }>(users: T[], tier: RoleTier | "all"): T[] {
  const filtered = tier === "all" ? users : users.filter((u) => roleTier(u.roles) === tier);
  return [...filtered].sort((a, b) => TIER_ORDER.indexOf(roleTier(a.roles)) - TIER_ORDER.indexOf(roleTier(b.roles)));
}
