package com.company.cms.domain.messenger.dto;

// 안 읽은 메시지 수를 일반 메시지와 공지 알림으로 나눠 센다 (채팅 버튼의 두 배지).
public record UnreadCounts(long messages, long notices) {

    public long total() {
        return messages + notices;
    }
}
