package com.company.cms.domain.user.service;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;

// 로그인 실패 제한. 계정 전체를 잠그지 않고 "이 계정을 이 IP 에서" 단위로 잠시 막는다.
// 예전에는 5번 틀리면 계정이 영구히 잠겨(관리자만 해제) 비밀번호를 모르는 남이 아무 계정이나 잠가 둘 수 있었다.
// 이제 공격자 IP 만 그 계정으로 로그인을 못 하고, 주인은 다른 IP(집·회사·휴대폰)에서 그대로 로그인한다.
// - 계정+IP: 5번 틀리면 15분 막고, 되풀이하면 30분·1시간…으로 늘린다 (최대 24시간). 맞히면 횟수를 지운다
// - IP: 여러 계정에 걸쳐 15분 안에 30번 틀리면 그 IP 의 로그인을 15분 막는다 (계정마다 4번씩 흔한 비밀번호를 돌려 보는 공격)
// - 비밀번호를 재설정하면 그 계정의 막힘을 모두 푼다
// 없는 아이디도 똑같이 센다 (막힘·실패 안내로 계정이 있는지 알아낼 수 없게).
// 메모리에만 두므로 재기동하면 초기화되고, 서버가 여럿이면 서버마다 따로 센다 — 공격을 늦추는 목적에는 충분하다
@Component
public class LoginThrottle {

    public static final int MAX_FAILURES = 5;
    static final Duration FIRST_BLOCK = Duration.ofMinutes(15);
    static final Duration MAX_BLOCK = Duration.ofHours(24);
    static final int MAX_IP_FAILURES = 30;
    static final Duration IP_WINDOW = Duration.ofMinutes(15);
    // 이만큼 조용하면 되풀이 기록(점점 늘어나는 막힘)도 잊는다
    private static final Duration FORGET_AFTER = Duration.ofDays(1);

    private static final class Entry {
        int failures;
        // 지금까지 막힌 횟수 (막힘 시간을 늘리는 데 쓴다)
        int strikes;
        Instant windowStart;
        Instant blockedUntil;
    }

    private final Clock clock;
    private final Cache<String, Entry> byAccountIp = Caffeine.newBuilder().expireAfterAccess(FORGET_AFTER).maximumSize(200_000).build();
    private final Cache<String, Entry> byIp = Caffeine.newBuilder().expireAfterAccess(FORGET_AFTER).maximumSize(100_000).build();

    public LoginThrottle(Clock clock) {
        this.clock = clock;
    }

    // 막혀 있으면 남은 시간, 아니면 null
    public Duration blockedFor(String username, String ip) {
        Instant now = clock.instant();
        Duration left = remaining(byAccountIp.getIfPresent(accountKey(username, ip)), now);
        Duration ipLeft = remaining(byIp.getIfPresent(ipKey(ip)), now);
        if (left == null) return ipLeft;
        if (ipLeft == null) return left;
        return left.compareTo(ipLeft) >= 0 ? left : ipLeft;
    }

    // 실패를 센다. 이번 실패로 막혔으면 0, 아니면 계정+IP 의 지금까지 실패 수(1..MAX_FAILURES-1)
    public synchronized int recordFailure(String username, String ip) {
        Instant now = clock.instant();

        Entry ipEntry = byIp.get(ipKey(ip), k -> new Entry());
        if (ipEntry.windowStart == null || !now.isBefore(ipEntry.windowStart.plus(IP_WINDOW))) {
            ipEntry.windowStart = now;
            ipEntry.failures = 0;
        }
        ipEntry.failures++;
        boolean ipBlocked = false;
        if (ipEntry.failures >= MAX_IP_FAILURES) {
            block(ipEntry, now);
            ipBlocked = true;
        }

        Entry entry = byAccountIp.get(accountKey(username, ip), k -> new Entry());
        entry.failures++;
        if (entry.failures >= MAX_FAILURES) {
            block(entry, now);
            return 0;
        }
        return ipBlocked ? 0 : entry.failures;
    }

    // 맞혔으면 그 계정+IP 의 실패를 지운다 (IP 전체 기록은 남긴다 — 한 계정만 맞히며 다른 계정을 계속 두드리는 것을 막게)
    public void recordSuccess(String username, String ip) {
        byAccountIp.invalidate(accountKey(username, ip));
    }

    // 비밀번호 재설정: 그 계정의 모든 IP 막힘을 푼다
    public void clearAccount(String username) {
        String prefix = normalize(username) + "|";
        byAccountIp.asMap().keySet().removeIf(key -> key.startsWith(prefix));
    }

    private static void block(Entry entry, Instant now) {
        entry.strikes++;
        entry.failures = 0;
        entry.windowStart = null;
        // 15분 → 30분 → 1시간 … (최대 24시간)
        Duration length = FIRST_BLOCK.multipliedBy(1L << Math.min(entry.strikes - 1, 10));
        entry.blockedUntil = now.plus(length.compareTo(MAX_BLOCK) > 0 ? MAX_BLOCK : length);
    }

    private static Duration remaining(Entry entry, Instant now) {
        if (entry == null || entry.blockedUntil == null || !now.isBefore(entry.blockedUntil)) return null;
        return Duration.between(now, entry.blockedUntil);
    }

    // DB 는 아이디의 대소문자를 가리지 않으므로 여기서도 같게 본다
    private static String normalize(String username) {
        return username == null ? "" : username.strip().toLowerCase(Locale.ROOT);
    }

    private static String accountKey(String username, String ip) {
        return normalize(username) + "|" + (ip == null ? "" : ip);
    }

    private static String ipKey(String ip) {
        return ip == null ? "" : ip;
    }
}
