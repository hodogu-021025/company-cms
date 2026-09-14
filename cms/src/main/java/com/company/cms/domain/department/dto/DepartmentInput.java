package com.company.cms.domain.department.dto;

import com.company.cms.domain.department.entity.Department;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DepartmentInput(
        @NotBlank(message = "부서 이름을 입력해주세요.")
        @Size(max = Department.MAX_NAME, message = "부서 이름은 50자 이내여야 합니다.") String name
) {
}
