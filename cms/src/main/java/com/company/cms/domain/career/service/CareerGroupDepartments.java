package com.company.cms.domain.career.service;

import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

// 채용 직군(frontend/src/data/careerGroups.ts 의 slug)과 그 직군의 채용을 맡는 부서의 짝.
// 부서 이름은 부서 관리(departments.name)·사용자의 department 와 글자 그대로 같아야 팀장에게 채용 관리가 열린다.
public final class CareerGroupDepartments {

    private static final Map<String, String> DEPARTMENT_BY_GROUP = Map.of(
            "develop", "개발팀",
            "operate", "운영팀",
            "business", "영업팀");

    private CareerGroupDepartments() {
    }

    public static Set<String> allGroups() {
        return DEPARTMENT_BY_GROUP.keySet();
    }

    // 이 부서가 맡는 직군들. 맡은 직군이 없으면 빈 집합 (그 부서 팀장에게는 채용 관리가 비어 보인다)
    public static Set<String> groupsForDepartment(String department) {
        if (department == null) return Set.of();
        return DEPARTMENT_BY_GROUP.entrySet().stream()
                .filter(e -> e.getValue().equals(department.strip()))
                .map(Map.Entry::getKey)
                .collect(Collectors.toSet());
    }
}
