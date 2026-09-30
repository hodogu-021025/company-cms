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
import java.util.EnumMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongFunction;

// 인트라넷 SSE 연결 관리 (docs/sse-migration.md 7절).
//  - 사용자별로 여러 탭의 연결을 들고 있고, 사용자당 최대 개수를 넘으면 가장 오래된 연결을 닫는다.
//  - 유지 신호(event: alive)를 주기적으로 보내 죽은 연결을 치우고, 최대 수명이 지난 연결은 bye(timeout)로 닫는다.
//    주석이 아니라 이름 있는 이벤트라서 브라우저 코드도 볼 수 있다. 조용히 죽은 연결(절전, 중간 장비의 소켓 정리)을
//    클라이언트가 스스로 알아채고 다시 붙게 하려는 것이다. 보내는 주기를 함께 실어 클라이언트가 기준을 맞춘다.
//  - 계정 잠금·삭제·권한 회수(revoked), 서버 종료(shutdown), 개수 초과(limit) 때도 bye 에 사유를 실어 닫는다.
//    클라이언트는 사유를 보고 즉시 다시 붙을지(timeout, shutdown) 멈출지(limit, revoked) 정한다.
//  - 한 연결에 유지 신호와 이벤트가 동시에 쓰일 수 있어 연결마다 잠금으로 순서를 지킨다.
@Component
public class IntranetStreamRegistry {

    private static final Logger log = LoggerFactory.getLogger(IntranetStreamRegistry.class);

    public static final String BYE_EVENT = "bye";
    public static final String ALIVE_EVENT = "alive";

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
    // 연결이 이만큼 이상이면 붐비는 상태로 보고, 새 연결의 수명을 길게 준다. 30분마다 전원이 다시 붙으며
    // 전체를 다시 읽는 비용이 사람 수에 비례해 커지므로, 사람이 늘면 재연결 자체를 줄인다
    private volatile int busyThreshold;
    private volatile Duration busyMaxAge;
    private volatile boolean busy;
    // 전송 쪽 상태(대기열 길이 등)를 현황 로그에 함께 적기 위해 IntranetStreamPublisher 가 붙여 준다
    private volatile java.util.function.Supplier<String> senderStatus = () -> null;
    // 유지 신호에 실어 보내는 주기. 클라이언트는 이 값의 세 배가 지나도록 아무것도 못 받으면 죽은 연결로 본다
    private final String aliveData;
    private final LongFunction<SseEmitter> emitterFactory;
    private final Map<Long, List<Connection>> connections = new ConcurrentHashMap<>();

    // 운영 관찰용 현황 (docs/sse-migration.md 13절 6단계). logStats 가 주기적으로 가져가며 0으로 되돌린다
    private final AtomicLong opened = new AtomicLong();
    private final Map<CloseReason, AtomicLong> closedByReason = new EnumMap<>(CloseReason.class);
    // 서버가 bye 로 닫은 것이 아니라 브라우저가 사라져 빠진 연결 (탭 닫기, 새로고침, 네트워크 끊김)
    private final AtomicLong dropped = new AtomicLong();
    private final AtomicInteger peakConnections = new AtomicInteger();
    private volatile Instant statsSince;

    @Autowired
    public IntranetStreamRegistry(Clock clock,
                                  @Value("${intranet.stream.max-age-ms:1800000}") long maxAgeMs,
                                  @Value("${intranet.stream.max-connections-per-user:10}") int maxPerUser,
                                  @Value("${intranet.stream.heartbeat-ms:25000}") long heartbeatMs,
                                  @Value("${intranet.stream.busy-connections:50}") int busyConnections,
                                  @Value("${intranet.stream.busy-max-age-ms:7200000}") long busyMaxAgeMs) {
        this(clock, Duration.ofMillis(maxAgeMs), maxPerUser, Duration.ofMillis(heartbeatMs),
                timeoutMs -> new SseEmitter(timeoutMs));
        configureBusy(busyConnections, Duration.ofMillis(busyMaxAgeMs));
    }

    // 테스트에서 가짜 연결을 넣을 수 있게 연결 생성을 받는다
    IntranetStreamRegistry(Clock clock, Duration maxAge, int maxPerUser, Duration heartbeat,
                           LongFunction<SseEmitter> emitterFactory) {
        this.clock = clock;
        this.maxAge = maxAge;
        this.maxPerUser = maxPerUser;
        this.aliveData = "{\"everyMs\":" + heartbeat.toMillis() + "}";
        this.emitterFactory = emitterFactory;
        // 기본은 붐빔 판정 없음 (테스트가 필요할 때만 켠다)
        this.busyThreshold = Integer.MAX_VALUE;
        this.busyMaxAge = maxAge;
        for (CloseReason reason : CloseReason.values()) {
            closedByReason.put(reason, new AtomicLong());
        }
        this.statsSince = clock.instant();
    }

    // 붐빔 기준: 연결이 threshold 이상이면 새 연결의 수명을 busyMaxAge 로 준다
    void configureBusy(int threshold, Duration busyMaxAge) {
        this.busyThreshold = Math.max(1, threshold);
        this.busyMaxAge = busyMaxAge;
    }

    public void attachSenderStatus(java.util.function.Supplier<String> status) {
        this.senderStatus = status;
    }

    // 지금 연결 수로 새 연결의 수명을 정한다. 상태가 바뀌는 순간만 로그로 남긴다
    private Duration lifetimeForNewConnection() {
        boolean nowBusy = connectionCount() + 1 >= busyThreshold;
        if (nowBusy != busy) {
            busy = nowBusy;
            if (nowBusy) {
                log.info("인트라넷 스트림이 붐빕니다(연결 {}개 이상). 새 연결의 수명을 {}분으로 늘립니다.", busyThreshold, busyMaxAge.toMinutes());
            } else {
                log.info("인트라넷 스트림 연결이 {}개 아래로 줄어 새 연결의 수명을 {}분으로 되돌립니다.", busyThreshold, maxAge.toMinutes());
            }
        }
        return nowBusy ? busyMaxAge : maxAge;
    }

    // 새 연결. 최대 수명에 서버가 bye(timeout)로 먼저 닫으므로, 컨테이너 쪽 비동기 제한 시간은 1분 넉넉히 둔다
    public SseEmitter connect(Long userId) {
        Duration lifetime = lifetimeForNewConnection();
        SseEmitter emitter = emitterFactory.apply(lifetime.plusMinutes(1).toMillis());
        Instant openedAt = clock.instant();
        Connection connection = new Connection(userId, emitter, openedAt, openedAt.plus(lifetime));
        emitter.onCompletion(() -> drop(connection));
        emitter.onTimeout(() -> drop(connection));
        emitter.onError(error -> drop(connection));
        opened.incrementAndGet();

        // 목록에 넣고 빼는 일은 사용자 단위로 원자적으로 한다 (빈 목록을 치우는 쪽과 엇갈리지 않게)
        List<Connection> mine = connections.compute(userId, (id, list) -> {
            List<Connection> next = list == null ? new CopyOnWriteArrayList<>() : list;
            next.add(connection);
            return next;
        });
        while (mine.size() > maxPerUser) {
            close(mine.get(0), CloseReason.LIMIT);
            log.info("인트라넷 스트림 개수 초과로 가장 오래된 연결을 닫았습니다: userId={}, 사용자당 최대 {}개", userId, maxPerUser);
        }
        peakConnections.accumulateAndGet(connectionCount(), Math::max);

        // 첫 바이트를 바로 보내 프록시가 응답 헤더를 넘기게 한다
        if (!connection.send(SseEmitter.event().comment("connected"))) {
            drop(connection);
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

    // 계정 잠금·삭제·권한 회수, 비밀번호 변경·재설정 때 그 사람의 연결을 모두 닫는다
    public void closeUser(Long userId, CloseReason reason) {
        for (Connection connection : connections.getOrDefault(userId, List.of())) {
            close(connection, reason);
        }
    }

    // 변경이 실제로 저장된 뒤에만 닫는다. 되돌려진 작업 때문에 멀쩡한 사용자의 연결이 끊기지 않게 (트랜잭션 밖이면 바로)
    public void closeUserAfterCommit(Long userId, CloseReason reason) {
        if (!org.springframework.transaction.support.TransactionSynchronizationManager.isSynchronizationActive()) {
            closeUser(userId, reason);
            return;
        }
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                new org.springframework.transaction.support.TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        closeUser(userId, reason);
                    }
                });
    }

    // 유지 신호. 보내기에 실패한 연결(브라우저가 사라짐)은 치우고, 최대 수명이 지난 연결은 bye(timeout)로 닫는다
    @Scheduled(fixedRateString = "${intranet.stream.heartbeat-ms:25000}", initialDelayString = "${intranet.stream.heartbeat-ms:25000}")
    public void heartbeat() {
        Instant now = clock.instant();
        for (List<Connection> list : connections.values()) {
            for (Connection connection : list) {
                if (!now.isBefore(connection.expiresAt)) {
                    close(connection, CloseReason.TIMEOUT);
                } else if (!connection.send(SseEmitter.event().name(ALIVE_EVENT).data(aliveData))) {
                    drop(connection);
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

    // 운영 관찰용 현황 로그. 연결도 없고 그동안 오간 것도 없으면 남기지 않는다 (밤사이 같은 줄이 쌓이지 않게)
    @Scheduled(fixedRateString = "${intranet.stream.stats-log-ms:300000}", initialDelayString = "${intranet.stream.stats-log-ms:300000}")
    public void logStats() {
        Stats stats = takeStats();
        if (stats.idle()) return;
        String sender = senderStatus.get();
        log.info("인트라넷 스트림 현황(최근 {}분): 사용자 {}명·연결 {}개(최대 {}개), 새 연결 {}, 수명 만료 {}, 서버 종료 {}, 개수 초과 {}, 권한 회수 {}, 끊김 {}, 수명 {}분{}{}",
                stats.period().toMinutes(), stats.users(), stats.connections(), stats.peakConnections(), stats.opened(),
                stats.timeout(), stats.shutdown(), stats.limit(), stats.revoked(), stats.dropped(),
                (busy ? busyMaxAge : maxAge).toMinutes(), busy ? "(붐빔)" : "", sender == null ? "" : ", " + sender);
    }

    // 지난번에 가져간 뒤의 현황을 돌려주고 수를 0으로 되돌린다. 최대 연결 수는 지금 연결 수부터 다시 잰다
    Stats takeStats() {
        Instant now = clock.instant();
        int current = connectionCount();
        Stats stats = new Stats(
                Duration.between(statsSince, now),
                connections.size(),
                current,
                Math.max(peakConnections.getAndSet(current), current),
                opened.getAndSet(0),
                closedByReason.get(CloseReason.TIMEOUT).getAndSet(0),
                closedByReason.get(CloseReason.SHUTDOWN).getAndSet(0),
                closedByReason.get(CloseReason.LIMIT).getAndSet(0),
                closedByReason.get(CloseReason.REVOKED).getAndSet(0),
                dropped.getAndSet(0));
        statsSince = now;
        return stats;
    }

    record Stats(Duration period, int users, int connections, int peakConnections, long opened,
                 long timeout, long shutdown, long limit, long revoked, long dropped) {

        boolean idle() {
            return connections == 0 && opened == 0 && timeout == 0 && shutdown == 0 && limit == 0 && revoked == 0 && dropped == 0;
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
        drop(connection);
        return 0;
    }

    // 서버가 사유를 실어 닫는다. 닫는 동안 컨테이너 완료 알림(drop)이 먼저 올 수 있어 사유를 먼저 센다
    private void close(Connection connection, CloseReason reason) {
        if (connection.markEnded()) closedByReason.get(reason).incrementAndGet();
        connection.close(reason);
        remove(connection);
    }

    // 브라우저가 사라져 빠진 연결. 서버가 이미 닫은 연결의 뒤늦은 알림이면 세지 않는다
    private void drop(Connection connection) {
        if (connection.markEnded()) dropped.incrementAndGet();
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
        // 이 시각이 지나면 유지 신호 때 bye(timeout)로 닫는다. 붐빌 때 열린 연결은 더 길다
        private final Instant expiresAt;
        private final Object lock = new Object();
        private boolean closed;
        // 현황에서 한 연결을 한 번만 세도록, 처음 끝난 이유만 센다
        private final AtomicBoolean ended = new AtomicBoolean();

        boolean markEnded() {
            return ended.compareAndSet(false, true);
        }

        private Connection(Long userId, SseEmitter emitter, Instant openedAt, Instant expiresAt) {
            this.userId = userId;
            this.emitter = emitter;
            this.openedAt = openedAt;
            this.expiresAt = expiresAt;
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
