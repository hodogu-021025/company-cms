package com.company.cms.domain.user.entity;

import java.util.Collection;
import java.util.List;

// 계정 관리에서 고르는 권한 등급. 회원 < 직원 < 팀장 < 관리자 순이고, 가진 권한 중 가장 높은 것이 그 계정의 등급이다.
// 등급마다 가질 직원 계열 권한이 정해져 있다 (ROLE_MEMBER 는 가입 때 받은 그대로 둔다).
// 관리자는 어디서나 직원으로도 취급되므로 직원 권한을 따로 붙이지 않는다
public enum RoleTier {
    MEMBER("회원", List.of()),
    EMPLOYEE("직원", List.of("ROLE_EMPLOYEE")),
    MANAGER("팀장", List.of("ROLE_EMPLOYEE", "ROLE_MANAGER")),
    ADMIN("관리자", List.of("ROLE_ADMIN"));

    // 등급이 정하는 권한들 (이 밖의 직원 계열 권한은 뺀다)
    public static final List<String> STAFF_ROLES = List.of("ROLE_EMPLOYEE", "ROLE_MANAGER", "ROLE_ADMIN");

    private final String label;
    private final List<String> staffRoles;

    RoleTier(String label, List<String> staffRoles) {
        this.label = label;
        this.staffRoles = staffRoles;
    }

    public String label() {
        return label;
    }

    public List<String> staffRoles() {
        return staffRoles;
    }

    public static RoleTier of(Collection<String> roleNames) {
        if (roleNames.contains("ROLE_ADMIN")) return ADMIN;
        if (roleNames.contains("ROLE_MANAGER")) return MANAGER;
        if (roleNames.contains("ROLE_EMPLOYEE")) return EMPLOYEE;
        return MEMBER;
    }
}
