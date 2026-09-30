package com.company.cms.domain.department.dto;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

// 조직도·내 부서에 보이는 사람 한 명. 로그인 아이디는 싣지 않는다 (화면에 쓰지 않고, 모든 직원에게 가는 응답이다)
public record DepartmentMember(
        Long id,
        String fullName,
        String email,
        String phoneNumber,
        // 팀장(ROLE_MANAGER) / 관리자(ROLE_ADMIN)
        boolean manager,
        boolean admin,
        boolean online,
        LocalDateTime lastSeenAt,
        // 사용 중이 아닌 계정(잠김·비활성)인지. 직원용 조직도에는 사용 중인 계정만 오므로 관리 화면에서만 true 가 있다
        boolean inactive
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
        return new DepartmentMember(first.id(), first.fullName(), first.email(), first.phoneNumber(),
                manager, admin, online, seen, first.status() != com.company.cms.domain.user.entity.UserStatus.ACTIVE);
    }
}
