import { apiJson } from "./client";

// 부서: 목록·조직도·내 부서(직원 이상)와 관리(관리자). 사용자와 부서는 이름으로 이어진다.
export interface Department {
  id: number;
  name: string;
}

export interface DepartmentMember {
  id: number;
  username: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  manager: boolean;
  admin: boolean;
  online: boolean;
  lastSeenAt: string | null;
}

export interface DepartmentGroup {
  id: number;
  name: string;
  // 팀장 → 관리자 → 그 밖, 이름순
  members: DepartmentMember[];
}

export interface Organization {
  departments: DepartmentGroup[];
  // 아직 부서가 없는 직원
  unassigned: DepartmentMember[];
}

export function fetchDepartments(): Promise<Department[]> {
  return apiJson<Department[]>("/intranet/departments");
}

export function fetchOrganization(): Promise<Organization> {
  return apiJson<Organization>("/intranet/departments/organization");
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
