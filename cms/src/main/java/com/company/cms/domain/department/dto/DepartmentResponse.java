package com.company.cms.domain.department.dto;

import com.company.cms.domain.department.entity.Department;

public record DepartmentResponse(Long id, String name) {
    public static DepartmentResponse from(Department d) {
        return new DepartmentResponse(d.getId(), d.getName());
    }
}
