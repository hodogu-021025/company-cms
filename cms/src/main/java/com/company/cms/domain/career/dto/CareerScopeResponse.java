package com.company.cms.domain.career.dto;

import com.company.cms.domain.career.service.CareerGroupDepartments;
import com.company.cms.domain.career.service.CareerScope;

import java.util.List;

// 로그인한 사람이 채용 관리에서 다룰 수 있는 직군. all 이면(관리자) 공통 문항도 만들 수 있다
public record CareerScopeResponse(boolean all, List<String> groups) {
    public static CareerScopeResponse from(CareerScope scope) {
        List<String> groups = (scope.isAll() ? CareerGroupDepartments.allGroups() : scope.groups()).stream().sorted().toList();
        return new CareerScopeResponse(scope.isAll(), groups);
    }
}
