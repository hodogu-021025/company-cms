package com.company.cms.domain.stream.service;

import com.company.cms.common.security.AuthenticatedUser;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

// SSE 연결용 1회용 티켓 (docs/sse-migration.md 6절).
// 브라우저 EventSource 는 Authorization 헤더를 붙일 수 없어서, 로그인한 요청으로 짧게 쓰고 버리는 티켓을 받아 연결 주소에 싣는다.
// 토큰 자체는 주소에 남지 않고, 티켓은 한 번 쓰거나 유효 시간이 지나면 사라진다.
// 서버 메모리에 두므로 백엔드가 한 대일 때만 맞다 (여러 대로 늘리면 공용 저장소가 필요하다).
@Service
public class StreamTicketService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int TICKET_BYTES = 24;
    // 한 사람이 동시에 들고 있을 수 있는 미사용 티켓 수. 탭 여러 개가 함께 연결해도 넉넉하고,
    // 연달아 발급받아 메모리를 채우는 것은 막는다 (넘으면 그 사람의 가장 오래된 티켓을 버린다)
    static final int MAX_OUTSTANDING_PER_USER = 5;

    private final Clock clock;
    private final Duration ttl;
    private final Map<String, Entry> tickets = new ConcurrentHashMap<>();

    public StreamTicketService(Clock clock, @Value("${intranet.stream.ticket-ttl-seconds:30}") long ttlSeconds) {
        this.clock = clock;
        this.ttl = Duration.ofSeconds(ttlSeconds);
    }

    public record Issued(String ticket, long expiresInSeconds) {
    }

    private record Entry(AuthenticatedUser user, Instant expiresAt) {
    }

    // 발급할 때 만료된 티켓을 함께 치운다 (따로 청소 작업을 돌리지 않아도 쌓이지 않는다)
    public Issued issue(AuthenticatedUser user) {
        Instant now = clock.instant();
        tickets.values().removeIf(entry -> !now.isBefore(entry.expiresAt()));
        java.util.List<Map.Entry<String, Entry>> mine = tickets.entrySet().stream()
                .filter(e -> e.getValue().user().userId().equals(user.userId()))
                .sorted(java.util.Comparator.comparing((Map.Entry<String, Entry> e) -> e.getValue().expiresAt()))
                .toList();
        for (int i = 0; i <= mine.size() - MAX_OUTSTANDING_PER_USER; i++) {
            tickets.remove(mine.get(i).getKey());
        }
        byte[] bytes = new byte[TICKET_BYTES];
        RANDOM.nextBytes(bytes);
        String ticket = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tickets.put(ticket, new Entry(user, now.plus(ttl)));
        return new Issued(ticket, ttl.toSeconds());
    }

    // 티켓을 꺼내면서 바로 지운다. 두 요청이 같은 티켓으로 동시에 와도 한쪽만 성공한다
    public Optional<AuthenticatedUser> consume(String ticket) {
        if (ticket == null || ticket.isBlank()) return Optional.empty();
        Entry entry = tickets.remove(ticket);
        if (entry == null || !clock.instant().isBefore(entry.expiresAt())) return Optional.empty();
        return Optional.of(entry.user());
    }

    // 테스트용: 아직 쓰지 않은 티켓 수
    int outstanding() {
        return tickets.size();
    }
}
