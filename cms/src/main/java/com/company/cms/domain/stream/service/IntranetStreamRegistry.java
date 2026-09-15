package com.company.cms.domain.stream.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.LongFunction;

// 인트라넷 SSE 연결 관리 (docs/sse-migration.md 7절).
//  - 사용자별로 여러 탭의 연결을 들고 있고, 사용자당 최대 개수를 넘으면 가장 오래된 연결을 닫는다.
//  - 유지 신호(": ping" 주석)를 주기적으로 보내 죽은 연결을 치우고, 최대 수명이 지난 연결은 bye(timeout)로 닫는다.
//  - 계정 잠금·삭제·권한 회수(revoked), 서버 종료(shutdown), 개수 초과(limit) 때도 bye 에 사유를 실어 닫는다.
//    클라이언트는 사유를 보고 즉시 다시 붙을지(timeout, shutdown) 멈출지(limit, revoked) 정한다.
//  - 한 연결에 유지 신호와 이벤트가 동시에 쓰일 수 있어 연결마다 잠금으로 순서를 지킨다.
@Component
public class IntranetStreamRegistry {

    private static final Logger log = LoggerFactory.getLogger(IntranetStreamRegistry.class);

    public static final String BYE_EVENT = "bye";

    public enum CloseReason {
        TIMEOUT("timeout"), SHUTDOWN("shutdown"), LIMIT("limit"), REVOKED("revoked");

        private final String wire;

        CloseReason(String wire) {
            this.wire = wire;
        }

        public String wire() {
            return wire;
        }
    }

    private final Clock clock;
    private final Duration maxAge;
    private final int maxPerUser;
    private final LongFunction<SseEmitter> emitterFactory;
    private final Map<Long, List<Connection>> connections = new ConcurrentHashMap<>();

    @Autowired
    public IntranetStreamRegistry(Clock clock,
                                  @Value("${intranet.stream.max-age-ms:1800000}") long maxAgeMs,
                                  @Value("${intranet.stream.max-connections-per-user:10}") int maxPerUser) {
        this(clock, Duration.ofMillis(maxAgeMs), maxPerUser, timeoutMs -> new SseEmitter(timeoutMs));
    }

    // 테스트에서 가짜 연결을 넣을 수 있게 연결 생성을 받는다
    IntranetStreamRegistry(Clock clock, Duration maxAge, int maxPerUser, LongFunction<SseEmitter> emitterFactory) {
        this.clock = clock;
        this.maxAge = maxAge;
        this.maxPerUser = maxPerUser;
        this.emitterFactory = emitterFactory;
    }

    // 새 연결. 최대 수명에 서버가 bye(timeout)로 먼저 닫으므로, 컨테이너 쪽 비동기 제한 시간은 1분 넉넉히 둔다
    public SseEmitter connect(Long userId) {
        SseEmitter emitter = emitterFactory.apply(maxAge.plusMinutes(1).toMillis());
        Connection connection = new Connection(userId, emitter, clock.instant());
        emitter.onCompletion(() -> remove(connection));
        emitter.onTimeout(() -> remove(connection));
        emitter.onError(error -> remove(connection));

        // 목록에 넣고 빼는 일은 사용자 단위로 원자적으로 한다 (빈 목록을 치우는 쪽과 엇갈리지 않게)
        List<Connection> mine = connections.compute(userId, (id, list) -> {
            List<Connection> next = list == null ? new CopyOnWriteArrayList<>() : list;
            next.add(connection);
            return next;
        });
        while (mine.size() > maxPerUser) {
            close(mine.get(0), CloseReason.LIMIT);
        }

        // 첫 바이트를 바로 보내 프록시가 응답 헤더를 넘기게 한다
        if (!connection.send(SseEmitter.event().comment("connected"))) {
            remove(connection);
        }
        log.debug("인트라넷 스트림 연결: userId={}, 이 사용자 {}개, 전체 {}개", userId, mine.size(), connectionCount());
        return emitter;
    }

    // 이 사용자들의 모든 연결에 이벤트를 보낸다. 실제로 보낸 연결 수를 돌려준다
    public int sendToUsers(Collection<Long> userIds, String eventName, String jsonData) {
        int delivered = 0;
        for (Long userId : new LinkedHashSet<>(userIds)) {
            for (Connection connection : connections.getOrDefault(userId, List.of())) {
                delivered += deliver(connection, eventName, jsonData);
            }
        }
        return delivered;
    }

    // 연결된 모든 사람에게 보낸다. 스트림은 직원·관리자만 열 수 있으므로 "연결된 직원 전원"과 같다
    public int sendToAll(String eventName, String jsonData) {
        int delivered = 0;
        for (List<Connection> list : connections.values()) {
            for (Connection connection : list) {
                delivered += deliver(connection, eventName, jsonData);
            }
        }
        return delivered;
    }

    // 계정 잠금·삭제·권한 회수 때 그 사람의 연결을 모두 닫는다
    public void closeUser(Long userId, CloseReason reason) {
        for (Connection connection : connections.getOrDefault(userId, List.of())) {
            close(connection, reason);
        }
    }

    // 유지 신호. 보내기에 실패한 연결(브라우저가 사라짐)은 치우고, 최대 수명이 지난 연결은 bye(timeout)로 닫는다
    @Scheduled(fixedRateString = "${intranet.stream.heartbeat-ms:25000}", initialDelayString = "${intranet.stream.heartbeat-ms:25000}")
    public void heartbeat() {
        Instant now = clock.instant();
        for (List<Connection> list : connections.values()) {
            for (Connection connection : list) {
                if (!now.isBefore(connection.openedAt.plus(maxAge))) {
                    close(connection, CloseReason.TIMEOUT);
                } else if (!connection.send(SseEmitter.event().comment("ping"))) {
                    remove(connection);
                }
            }
        }
    }

    // 서버가 내려갈 때 열린 연결을 모두 닫는다. 브라우저가 TCP 끊김을 기다리지 않고 바로 다시 붙게 한다.
    // @PreDestroy 는 웹 서버(Tomcat)가 이미 멈춘 뒤라 bye 가 브라우저에 닿지 않는다. 컨텍스트 종료 이벤트는
    // 웹 서버를 멈추기 전에 오므로 여기서 닫는다 (devtools 재시작도 같은 순서를 탄다)
    @EventListener(ContextClosedEvent.class)
    public void shutdown() {
        int count = connectionCount();
        for (List<Connection> list : connections.values()) {
            for (Connection connection : list) {
                close(connection, CloseReason.SHUTDOWN);
            }
        }
        if (count > 0) {
            log.info("서버 종료로 인트라넷 스트림 {}개를 닫았습니다.", count);
        }
    }

    // 지금 연결이 하나라도 남아 있는 사용자 id (StreamPresenceUpdater 가 접속 시각을 갱신하는 데 쓴다)
    public java.util.Set<Long> connectedUserIds() {
        return java.util.Set.copyOf(connections.keySet());
    }

    public int connectionCount() {
        return connections.values().stream().mapToInt(List::size).sum();
    }

    public int connectionCount(Long userId) {
        return connections.getOrDefault(userId, List.of()).size();
    }

    private int deliver(Connection connection, String eventName, String jsonData) {
        if (connection.send(SseEmitter.event().name(eventName).data(jsonData))) {
            return 1;
        }
        remove(connection);
        return 0;
    }

    private void close(Connection connection, CloseReason reason) {
        connection.close(reason);
        remove(connection);
    }

    private void remove(Connection connection) {
        connection.markClosed();
        connections.computeIfPresent(connection.userId, (id, list) -> {
            list.remove(connection);
            return list.isEmpty() ? null : list;
        });
    }

    private static final class Connection {

        private final Long userId;
        private final SseEmitter emitter;
        private final Instant openedAt;
        private final Object lock = new Object();
        private boolean closed;

        private Connection(Long userId, SseEmitter emitter, Instant openedAt) {
            this.userId = userId;
            this.emitter = emitter;
            this.openedAt = openedAt;
        }

        // 보냈으면 true. 이미 닫혔거나 브라우저가 사라져 쓰기가 실패하면 false
        boolean send(SseEmitter.SseEventBuilder event) {
            synchronized (lock) {
                if (closed) return false;
                try {
                    emitter.send(event);
                    return true;
                } catch (IOException | IllegalStateException e) {
                    // 쓰기 실패는 컨테이너가 오류 알림으로 연결을 정리한다. 여기서는 더 쓰지 않게만 표시한다
                    closed = true;
                    return false;
                }
            }
        }

        // 사유를 실은 bye 를 보내고 닫는다. 이미 끊긴 연결이면 사유는 못 전해도 닫기만 한다
        void close(CloseReason reason) {
            synchronized (lock) {
                if (closed) return;
                closed = true;
                try {
                    emitter.send(SseEmitter.event().name(BYE_EVENT).data("{\"reason\":\"" + reason.wire() + "\"}"));
                } catch (IOException | IllegalStateException ignored) {
                    // 받을 쪽이 없다
                }
                try {
                    emitter.complete();
                } catch (IllegalStateException ignored) {
                    // 이미 끝난 응답
                }
            }
        }

        void markClosed() {
            synchronized (lock) {
                closed = true;
            }
        }
    }
}
