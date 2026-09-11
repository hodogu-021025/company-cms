package com.company.cms.domain.messenger.dto;

import java.time.LocalDateTime;

// 대화 상대 목록용 프로젝션. 사용자 엔티티(권한 컬렉션까지)를 통째로 읽지 않고 필요한 다섯 컬럼만 가져온다.
public record ChatUserRow(Long id, String fullName, String department, LocalDateTime lastSeenAt, LocalDateTime lastLoginAt) {

    public LocalDateTime lastSeenOrLogin() {
        return lastSeenAt != null ? lastSeenAt : lastLoginAt;
    }
}
