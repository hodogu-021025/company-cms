package com.company.cms.domain.stream.service;

import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyEmitter;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class IntranetStreamRegistryTest {

    private final StreamTicketServiceTest.MutableClock clock =
            new StreamTicketServiceTest.MutableClock(Instant.parse("2026-09-15T00:00:00Z"));
    private final List<FakeEmitter> created = new ArrayList<>();
    private final IntranetStreamRegistry registry = new IntranetStreamRegistry(clock, Duration.ofMinutes(30), 3, Duration.ofSeconds(25), timeout -> {
        FakeEmitter emitter = new FakeEmitter(timeout);
        created.add(emitter);
        return emitter;
    });

    @Test
    void 연결하면_connected_주석을_바로_보내고_제한_시간은_최대_수명보다_길다() {
        registry.connect(1L);

        FakeEmitter emitter = created.get(0);
        assertEquals(List.of(":connected"), emitter.frames());
        assertTrue(emitter.getTimeout() > Duration.ofMinutes(30).toMillis());
        assertEquals(1, registry.connectionCount(1L));
    }

    @Test
    void 연결된_사용자_id_는_연결이_남아_있는_사람만_한_번씩() {
        registry.connect(1L);
        registry.connect(1L);
        registry.connect(2L);
        assertEquals(Set.of(1L, 2L), registry.connectedUserIds());

        created.get(2).fireCompletion();
        assertEquals(Set.of(1L), registry.connectedUserIds());
    }

    @Test
    void 사용자당_최대_개수를_넘으면_가장_오래된_연결을_limit_으로_닫는다() {
        for (int i = 0; i < 4; i++) {
            registry.connect(1L);
        }

        assertEquals(3, registry.connectionCount(1L));
        assertEquals(List.of(":connected", "event:bye data:{\"reason\":\"limit\"}"), created.get(0).frames());
        assertTrue(created.get(0).completed);
        assertFalse(created.get(3).completed);
    }

    @Test
    void 이벤트는_지정한_사용자의_모든_연결에만_간다() {
        registry.connect(1L);
        registry.connect(1L);
        registry.connect(2L);

        int delivered = registry.sendToUsers(List.of(1L, 1L, 99L), "chat", "{\"roomId\":5}");

        assertEquals(2, delivered);
        assertTrue(created.get(0).frames().contains("event:chat data:{\"roomId\":5}"));
        assertTrue(created.get(1).frames().contains("event:chat data:{\"roomId\":5}"));
        assertEquals(List.of(":connected"), created.get(2).frames());
        assertEquals(3, registry.sendToAll("notifications", "{}"));
    }

    @Test
    void 유지_신호는_주기와_함께_가고_보내기에_실패한_연결은_치운다() {
        registry.connect(1L);
        registry.connect(2L);
        created.get(1).failOnSend = true;

        registry.heartbeat();

        // 브라우저 코드가 볼 수 있도록 주석이 아니라 이름 있는 이벤트로 보낸다. 주기를 실어 클라이언트가 기준을 맞춘다
        assertEquals(List.of(":connected", "event:alive data:{\"everyMs\":25000}"), created.get(0).frames());
        assertEquals(1, registry.connectionCount());
        assertEquals(0, registry.connectionCount(2L));
    }

    @Test
    void 최대_수명이_지난_연결은_timeout_으로_닫는다() {
        registry.connect(1L);
        clock.advance(Duration.ofMinutes(20));
        registry.connect(1L);
        clock.advance(Duration.ofMinutes(10));

        registry.heartbeat();

        assertEquals(List.of(":connected", "event:bye data:{\"reason\":\"timeout\"}"), created.get(0).frames());
        assertTrue(created.get(0).completed);
        assertEquals(List.of(":connected", "event:alive data:{\"everyMs\":25000}"), created.get(1).frames());
        assertEquals(1, registry.connectionCount(1L));
    }

    @Test
    void 연결이_기준_이상으로_붐비면_새_연결의_수명을_늘린다() {
        // 연결 2개부터 붐빔으로 보고, 그때 열린 연결은 2시간 살린다
        registry.configureBusy(2, Duration.ofHours(2));

        registry.connect(1L);          // 1개째: 30분
        registry.connect(2L);          // 2개째: 붐빔 시작 → 2시간
        clock.advance(Duration.ofMinutes(31));
        registry.heartbeat();

        assertEquals(List.of(":connected", "event:bye data:{\"reason\":\"timeout\"}"), created.get(0).frames());
        assertEquals(List.of(":connected", "event:alive data:{\"everyMs\":25000}"), created.get(1).frames());
        assertEquals(1, registry.connectionCount());

        // 연결이 기준 아래로 줄어든 뒤 여는 연결은 다시 30분이다 (남은 1개를 닫아 0개로 만든 뒤 연다)
        registry.closeUser(2L, IntranetStreamRegistry.CloseReason.REVOKED);
        registry.connect(3L);
        clock.advance(Duration.ofMinutes(31));
        registry.heartbeat();
        assertEquals(List.of(":connected", "event:bye data:{\"reason\":\"timeout\"}"), created.get(2).frames());
        assertEquals(0, registry.connectionCount());
    }

    @Test
    void 계정_회수와_서버_종료는_사유를_실어_닫는다() {
        registry.connect(1L);
        registry.connect(2L);

        registry.closeUser(1L, IntranetStreamRegistry.CloseReason.REVOKED);
        assertEquals(List.of(":connected", "event:bye data:{\"reason\":\"revoked\"}"), created.get(0).frames());
        assertEquals(0, registry.connectionCount(1L));

        registry.shutdown();
        assertEquals(List.of(":connected", "event:bye data:{\"reason\":\"shutdown\"}"), created.get(1).frames());
        assertEquals(0, registry.connectionCount());

        // 닫힌 연결에는 더 보내지 않는다
        assertEquals(0, registry.sendToAll("notifications", "{}"));
        assertEquals(2, created.get(1).frames().size());
    }

    @Test
    void 브라우저가_끊으면_컨테이너_알림으로_목록에서_빠진다() {
        registry.connect(1L);

        created.get(0).fireCompletion();

        assertEquals(0, registry.connectionCount());
    }

    @Test
    void 현황은_새_연결과_끝난_이유별_수를_세고_가져가면_0으로_돌아간다() {
        for (int i = 0; i < 4; i++) {
            registry.connect(1L);
        }
        registry.connect(2L);
        created.get(4).failOnSend = true;
        clock.advance(Duration.ofMinutes(5));
        registry.heartbeat();
        registry.closeUser(1L, IntranetStreamRegistry.CloseReason.REVOKED);

        IntranetStreamRegistry.Stats stats = registry.takeStats();

        assertEquals(new IntranetStreamRegistry.Stats(Duration.ofMinutes(5), 0, 0, 4, 5, 0, 0, 1, 3, 1), stats);
        assertFalse(stats.idle());
        IntranetStreamRegistry.Stats next = registry.takeStats();
        assertEquals(new IntranetStreamRegistry.Stats(Duration.ZERO, 0, 0, 0, 0, 0, 0, 0, 0, 0), next);
        assertTrue(next.idle());
    }

    @Test
    void 서버가_닫은_연결의_뒤늦은_완료_알림은_끊김으로_다시_세지_않는다() {
        registry.connect(1L);
        registry.connect(2L);

        // 가짜 연결은 complete() 안에서 완료 알림을 바로 부른다 (실제 컨테이너는 나중에 부른다)
        registry.closeUser(1L, IntranetStreamRegistry.CloseReason.REVOKED);
        created.get(0).fireCompletion();
        created.get(1).fireCompletion();
        created.get(1).fireCompletion();

        IntranetStreamRegistry.Stats stats = registry.takeStats();
        assertEquals(1, stats.revoked());
        assertEquals(1, stats.dropped());
    }

    @Test
    void 연결이_남아_있으면_가져간_뒤에도_지금_연결_수가_현황에_남는다() {
        registry.connect(1L);
        registry.connect(1L);
        registry.takeStats();

        IntranetStreamRegistry.Stats stats = registry.takeStats();

        assertEquals(1, stats.users());
        assertEquals(2, stats.connections());
        assertEquals(2, stats.peakConnections());
        assertEquals(0, stats.opened());
        assertFalse(stats.idle());
    }

    // 실제 응답 없이 보낸 내용을 기록한다. 한 이벤트의 조각을 이어 붙여 "필드:값" 을 공백으로 구분한 한 줄로 만든다
    static final class FakeEmitter extends SseEmitter {

        private final List<String> frames = new ArrayList<>();
        private Runnable completionCallback = () -> { };
        boolean failOnSend;
        boolean completed;

        FakeEmitter(Long timeout) {
            super(timeout);
        }

        @Override
        public void send(SseEventBuilder builder) throws IOException {
            if (failOnSend) throw new IOException("broken pipe");
            if (completed) throw new IllegalStateException("already completed");
            Set<ResponseBodyEmitter.DataWithMediaType> parts = builder.build();
            String raw = parts.stream().map(part -> String.valueOf(part.getData())).collect(Collectors.joining());
            frames.add(raw.trim().lines().map(String::trim).collect(Collectors.joining(" ")));
        }

        @Override
        public synchronized void complete() {
            completed = true;
            completionCallback.run();
        }

        @Override
        public synchronized void onCompletion(Runnable callback) {
            completionCallback = callback;
        }

        void fireCompletion() {
            completionCallback.run();
        }

        List<String> frames() {
            return frames;
        }
    }
}
