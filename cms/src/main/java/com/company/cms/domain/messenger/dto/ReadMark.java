package com.company.cms.domain.messenger.dto;

// 방 참여자 한 명이 어디까지 읽었는지 (아직 아무것도 안 읽었으면 lastReadMessageId 가 null)
public record ReadMark(Long userId, Long lastReadMessageId) {

    // 이 메시지를 아직 읽지 않았는지
    public boolean hasNotRead(Long messageId) {
        return lastReadMessageId == null || lastReadMessageId < messageId;
    }
}
