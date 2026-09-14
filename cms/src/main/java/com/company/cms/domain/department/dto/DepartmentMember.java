package com.company.cms.domain.department.dto;

import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;

import java.time.Duration;
import java.time.LocalDateTime;

// 조직도·내 부서에 보이는 사람 한 명
public record DepartmentMember(
        Long id,
        String username,
        String fullName,
        String email,
        String phoneNumber,
        // 팀장(ROLE_MANAGER) / 관리자(ROLE_ADMIN)
        boolean manager,
        boolean admin,
        boolean online,
        LocalDateTime lastSeenAt
) {
    public static DepartmentMember from(User user, Duration onlineWindow) {
        boolean manager = false;
        boolean admin = false;
        for (UserRole ur : user.getUserRoles()) {
            String role = ur.getRole().getRoleName();
            if ("ROLE_MANAGER".equals(role)) manager = true;
            if ("ROLE_ADMIN".equals(role)) admin = true;
        }
        return new DepartmentMember(user.getId(), user.getUsername(), user.getFullName(), user.getEmail(), user.getPhoneNumber(),
                manager, admin, user.isOnlineWithin(onlineWindow), user.lastSeenOrLogin());
    }
}
