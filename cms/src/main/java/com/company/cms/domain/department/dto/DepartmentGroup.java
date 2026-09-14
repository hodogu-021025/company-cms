package com.company.cms.domain.department.dto;

import java.util.List;

// 부서 하나와 그 구성원 (팀장이 먼저, 그다음 이름순)
public record DepartmentGroup(Long id, String name, List<DepartmentMember> members) {
}
