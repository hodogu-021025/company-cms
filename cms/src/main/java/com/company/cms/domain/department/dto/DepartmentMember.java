package com.company.cms.domain.department.dto;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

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
    // 같은 사람의 역할 행들(역할마다 한 행)을 한 명으로 합친다. 온라인 판정은 User.isOnlineWithin 과 같다:
    // 마지막 접속(없으면 마지막 로그인)이 window 안이면 온라인
    public static DepartmentMember fromRows(List<DepartmentMemberRow> rows, Duration onlineWindow) {
        DepartmentMemberRow first = rows.get(0);
        boolean manager = false;
        boolean admin = false;
        for (DepartmentMemberRow row : rows) {
            if ("ROLE_MANAGER".equals(row.roleName())) manager = true;
            if ("ROLE_ADMIN".equals(row.roleName())) admin = true;
        }
        LocalDateTime seen = first.lastSeenAt() != null ? first.lastSeenAt() : first.lastLoginAt();
        boolean online = seen != null && seen.isAfter(LocalDateTime.now().minus(onlineWindow));
        return new DepartmentMember(first.id(), first.username(), first.fullName(), first.email(), first.phoneNumber(),
                manager, admin, online, seen);
    }
}
