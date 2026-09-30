package com.company.cms.domain.stream.service;

import com.company.cms.common.security.AuthenticatedUser;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class StreamTicketServiceTest {

    private static final AuthenticatedUser EMPLOYEE = new AuthenticatedUser(7L, "employee", Set.of("ROLE_EMPLOYEE"));

    private final MutableClock clock = new MutableClock(Instant.parse("2026-09-15T00:00:00Z"));
    private final StreamTicketService service = new StreamTicketService(clock, 30);

    // 연달아 발급받아 메모리를 채우지 못하게, 한 사람의 미사용 티켓은 5개까지만 두고 넘으면 가장 오래된 것을 버린다
    @Test
    void 한_사람의_미사용_티켓은_정해진_수까지만_남는다() {
        AuthenticatedUser other = new AuthenticatedUser(8L, "other", Set.of("ROLE_EMPLOYEE"));
        String othersTicket = service.issue(other).ticket();
        java.util.List<String> mine = new java.util.ArrayList<>();
        for (int i = 0; i <= StreamTicketService.MAX_OUTSTANDING_PER_USER; i++) {
            clock.advance(Duration.ofMillis(10));
            mine.add(service.issue(EMPLOYEE).ticket());
        }
        assertEquals(StreamTicketService.MAX_OUTSTANDING_PER_USER + 1, service.outstanding());
        assertEquals(Optional.empty(), service.consume(mine.get(0)));
        assertEquals(Optional.of(EMPLOYEE), service.consume(mine.get(mine.size() - 1)));
        assertEquals(Optional.of(other), service.consume(othersTicket));
    }

    @Test
    void 티켓은_한_번만_쓸_수_있다() {
        StreamTicketService.Issued issued = service.issue(EMPLOYEE);

        assertEquals(30, issued.expiresInSeconds());
        assertEquals(Optional.of(EMPLOYEE), service.consume(issued.ticket()));
        assertTrue(service.consume(issued.ticket()).isEmpty());
    }

    @Test
    void 유효_시간이_지난_티켓은_거부된다() {
        String ticket = service.issue(EMPLOYEE).ticket();

        clock.advance(Duration.ofSeconds(30));

        assertTrue(service.consume(ticket).isEmpty());
    }

    @Test
    void 없거나_빈_티켓은_거부된다() {
        assertTrue(service.consume(null).isEmpty());
        assertTrue(service.consume("").isEmpty());
        assertTrue(service.consume("not-a-ticket").isEmpty());
    }

    @Test
    void 발급할_때마다_다른_티켓이고_만료된_티켓은_발급_때_치워진다() {
        String first = service.issue(EMPLOYEE).ticket();
        String second = service.issue(EMPLOYEE).ticket();
        assertNotEquals(first, second);
        assertEquals(2, service.outstanding());

        clock.advance(Duration.ofSeconds(31));
        service.issue(EMPLOYEE);

        assertEquals(1, service.outstanding());
    }

    static final class MutableClock extends Clock {

        private Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

        void advance(Duration duration) {
            now = now.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return ZoneId.of("Asia/Seoul");
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
