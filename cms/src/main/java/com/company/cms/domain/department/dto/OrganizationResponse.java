package com.company.cms.domain.department.dto;

import java.util.List;

// 조직도: 부서별 구성원 + 아직 부서가 없는 직원 (미배정 목록은 부서 관리(관리자) 응답에만 채운다)
public record OrganizationResponse(List<DepartmentGroup> departments, List<DepartmentMember> unassigned) {
}
