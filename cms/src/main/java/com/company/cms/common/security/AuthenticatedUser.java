package com.company.cms.common.security;

import java.util.Set;

public record AuthenticatedUser(Long userId, String username, Set<String> roles) {

    public boolean isAdmin() {
        return roles.contains("ROLE_ADMIN");
    }

    public boolean isEmployee() {
        return roles.contains("ROLE_EMPLOYEE") || roles.contains("ROLE_ADMIN");
    }

    public boolean isMember() {
        return roles.contains("ROLE_MEMBER");
    }
}