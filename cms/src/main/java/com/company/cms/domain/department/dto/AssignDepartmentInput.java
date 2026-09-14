package com.company.cms.domain.department.dto;

// departmentId 가 null 이면 미배정으로 돌린다
public record AssignDepartmentInput(Long departmentId) {
}
