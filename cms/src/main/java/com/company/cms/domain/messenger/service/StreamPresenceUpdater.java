package com.company.cms.domain.messenger.service;

import com.company.cms.domain.stream.service.IntranetStreamRegistry;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.Set;

// 인트라넷 스트림에 연결된 사람을 온라인으로 유지한다 (docs/sse-migration.md D7).
// 화면이 폴링을 늦춰도 온라인 표시가 멈추지 않게, 유지 신호와 같은 주기로 연결된 사용자의 접속 시각을 갱신한다.
// 연결 관리(IntranetStreamRegistry)는 채팅 코드를 모르고, 여기서 연결 목록만 받아 간다.
// 폴링 쪽 갱신(방 목록·배지 조회)은 그대로라 두 경로가 함께 동작하고, 같은 30초 제한을 공유한다.
@Component
@RequiredArgsConstructor
public class StreamPresenceUpdater {

    private static final Logger log = LoggerFactory.getLogger(StreamPresenceUpdater.class);

    private final IntranetStreamRegistry streamRegistry;
    private final MessengerService messengerService;

    @Scheduled(fixedRateString = "${intranet.stream.heartbeat-ms:25000}", initialDelayString = "${intranet.stream.heartbeat-ms:25000}")
    public void touchConnectedUsers() {
        Set<Long> connected = streamRegistry.connectedUserIds();
        if (connected.isEmpty()) return;
        try {
            messengerService.touchLastSeenOfConnected(connected);
        } catch (RuntimeException e) {
            log.warn("스트림 연결 사용자 {}명의 접속 시각을 갱신하지 못했습니다.", connected.size(), e);
        }
    }
}
