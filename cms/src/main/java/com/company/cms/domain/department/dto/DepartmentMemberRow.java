package com.company.cms.domain.department.dto;

import java.time.LocalDateTime;

// 조직도 조회의 한 행: 사용자 한 명의 역할 하나. 사용자 엔티티와 역할 컬렉션을 통째로 읽는 대신 필요한 컬럼만 가져오고,
// 역할이 여럿인 사람은 행이 여럿이므로 DepartmentMember.fromRows 가 사용자 단위로 합친다
public record DepartmentMemberRow(
        Long id,
        String fullName,
        String email,
        String phoneNumber,
        String department,
        com.company.cms.domain.user.entity.UserStatus status,
        LocalDateTime lastSeenAt,
        LocalDateTime lastLoginAt,
        String roleName
) {
}
