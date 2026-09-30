import { apiJson } from "./client";

// 부서: 조직도·내 부서(직원 이상)와 관리(관리자). 사용자와 부서는 이름으로 이어진다.
export interface Department {
  id: number;
  name: string;
}

// 로그인 아이디는 오지 않는다 (모든 직원에게 가는 응답이라 서버가 싣지 않는다)
export interface DepartmentMember {
  id: number;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  manager: boolean;
  admin: boolean;
  online: boolean;
  lastSeenAt: string | null;
  // 잠기거나 비활성화된 계정. 직원용 조직도에는 사용 중인 계정만 오므로 부서 관리(관리자) 응답에서만 true 가 있다
  inactive: boolean;
}

export interface DepartmentGroup {
  id: number;
  name: string;
  // 팀장 → 관리자 → 그 밖, 이름순
  members: DepartmentMember[];
}

export interface Organization {
  departments: DepartmentGroup[];
  // 아직 부서가 없는 직원 (부서 관리용 응답에만 채워진다. 직원용 조직도에서는 늘 빈 목록)
  unassigned: DepartmentMember[];
}

// 직원용 조직도: 사용 중인 계정만
export function fetchOrganization(): Promise<Organization> {
  return apiJson<Organization>("/intranet/departments/organization");
}

// 부서 관리(관리자): 잠긴·비활성 계정과 미배정 직원까지 (옮기거나 지울 때 빠진 사람이 없게)
export function fetchAdminOrganization(): Promise<Organization> {
  return apiJson<Organization>("/admin/departments/organization");
}

// 부서가 없으면 null (서버 204)
export function fetchMyDepartment(): Promise<DepartmentGroup | null> {
  return apiJson<DepartmentGroup | undefined>("/intranet/departments/mine").then((g) => g ?? null);
}

export function createDepartment(name: string): Promise<Department> {
  return apiJson<Department>("/admin/departments", { method: "POST", body: JSON.stringify({ name }) });
}

export function renameDepartment(id: number, name: string): Promise<Department> {
  return apiJson<Department>(`/admin/departments/${id}`, { method: "PUT", body: JSON.stringify({ name }) });
}

export function deleteDepartment(id: number): Promise<void> {
  return apiJson<void>(`/admin/departments/${id}`, { method: "DELETE" });
}

// departmentId null = 미배정
export function assignDepartment(userId: number, departmentId: number | null): Promise<void> {
  return apiJson<void>(`/admin/departments/users/${userId}`, { method: "PUT", body: JSON.stringify({ departmentId }) });
}
