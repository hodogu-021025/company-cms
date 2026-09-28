package com.company.cms.domain.career.service;

import java.util.Set;

// 채용 관리(지원서·적성검사 문항)에서 다룰 수 있는 직군 범위.
// 관리자는 전체(groups == null, 공통 문항 포함), 팀장은 자기 부서가 맡은 직군만 (CareerGroupDepartments)
public record CareerScope(Set<String> groups) {

    public static final CareerScope ALL = new CareerScope(null);

    public boolean isAll() {
        return groups == null;
    }

    // postingGroup 이 null 인 것(공통 문항)은 관리자만
    public boolean allows(String postingGroup) {
        return groups == null || (postingGroup != null && groups.contains(postingGroup));
    }
}
