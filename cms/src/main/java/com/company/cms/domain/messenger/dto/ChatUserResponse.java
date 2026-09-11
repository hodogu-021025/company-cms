package com.company.cms.domain.messenger.dto;

import java.time.LocalDateTime;

// 1:1 대화를 시작할 수 있는 상대(직원·관리자)와 접속 상태
public record ChatUserResponse(
        Long id,
        String fullName,
        String department,
        // 최근 몇 분 안에 채팅을 폴링했으면 true
        boolean online,
        // 마지막 접속 시각(채팅 폴링 또는 로그인). 한 번도 없으면 null
        LocalDateTime lastSeenAt
) {
}
