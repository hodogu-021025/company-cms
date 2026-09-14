package com.company.cms.common.security;

import java.util.Set;

public record AuthenticatedUser(Long userId, String username, Set<String> roles) {

    public boolean isAdmin() {
        return roles.contains("ROLE_ADMIN");
    }

    // 팀장: 같은 부서 직원의 휴가를 1차 승인한다
    public boolean isManager() {
        return roles.contains("ROLE_MANAGER");
    }

    public boolean isEmployee() {
        return roles.contains("ROLE_EMPLOYEE") || roles.contains("ROLE_ADMIN");
    }

    public boolean isMember() {
        return roles.contains("ROLE_MEMBER");
    }
}