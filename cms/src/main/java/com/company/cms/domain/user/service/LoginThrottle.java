package com.company.cms.domain.user.service;

import com.company.cms.common.exception.TooManyRequestsException;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.BooleanSupplier;

// 로그인 실패 제한. 계정 전체를 잠그지 않고 "이 계정을 이 IP 에서" 단위로 잠시 막는다.
// 예전에는 5번 틀리면 계정이 영구히 잠겨(관리자만 해제) 비밀번호를 모르는 남이 아무 계정이나 잠가 둘 수 있었다.
// 이제 공격자 IP 만 그 계정으로 로그인을 못 하고, 주인은 다른 IP(집·회사·휴대폰)에서 그대로 로그인한다.
// - 계정+IP: 5번 틀리면 15분 막고, 되풀이하면 30분·1시간…으로 늘린다 (최대 24시간). 맞히면 횟수를 지운다
// - IP: 여러 계정에 걸쳐 15분 안에 30번 틀리면 그 IP 의 로그인을 15분 막는다 (계정마다 4번씩 흔한 비밀번호를 돌려 보는 공격)
// - 계정 전체: IP 를 바꿔 가며 한 계정을 두드리는 공격의 상한. 한 시간 안에 모든 IP 를 합쳐 50번 틀리면 그 계정의 로그인을
//   15분 막는다. 단, 최근 30일 안에 그 계정으로 로그인에 성공한 IP(주인의 집·회사·휴대폰)는 막지 않는다
// - 비밀번호를 재설정하면 그 계정의 막힘을 모두 푼다
// 없는 아이디도 똑같이 센다 (막힘·실패 안내로 계정이 있는지 알아낼 수 없게).
// 로그인된 화면에서 현재 비밀번호를 다시 넣는 곳(비밀번호·이메일 변경, 탈퇴)의 실패 제한도 여기서 센다 (recheckPassword).
// 메모리에만 두므로 재기동하면 초기화되고, 서버가 여럿이면 서버마다 따로 센다 — 공격을 늦추는 목적에는 충분하다
@Component
public class LoginThrottle {

    public static final int MAX_FAILURES = 5;
    static final Duration FIRST_BLOCK = Duration.ofMinutes(15);
    static final Duration MAX_BLOCK = Duration.ofHours(24);
    static final int MAX_IP_FAILURES = 30;
    static final Duration IP_WINDOW = Duration.ofMinutes(15);
    static final int MAX_ACCOUNT_FAILURES = 50;
    static final Duration ACCOUNT_WINDOW = Duration.ofHours(1);
    static final Duration ACCOUNT_BLOCK = Duration.ofMinutes(15);
    static final Duration KNOWN_IP_TTL = Duration.ofDays(30);
    static final int MAX_RECHECK_FAILURES = 5;
    static final Duration RECHECK_BLOCK = Duration.ofMinutes(15);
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
    private final Cache<String, Entry> byAccount = Caffeine.newBuilder().expireAfterAccess(FORGET_AFTER).maximumSize(100_000).build();
    // 계정마다 로그인에 성공한 IP (계정 전체 막힘에서 빼 준다)
    private final Cache<String, Set<String>> knownIps = Caffeine.newBuilder().expireAfterWrite(KNOWN_IP_TTL).maximumSize(100_000).build();
    private final Cache<Long, Entry> recheckByUser = Caffeine.newBuilder().expireAfterAccess(FORGET_AFTER).maximumSize(100_000).build();

    public LoginThrottle(Clock clock) {
        this.clock = clock;
    }

    // 막혀 있으면 남은 시간, 아니면 null
    public Duration blockedFor(String username, String ip) {
        Instant now = clock.instant();
        Duration left = remaining(byAccountIp.getIfPresent(accountKey(username, ip)), now);
        left = longer(left, remaining(byIp.getIfPresent(ipKey(ip)), now));
        if (!isKnownIp(username, ip)) {
            left = longer(left, remaining(byAccount.getIfPresent(normalize(username)), now));
        }
        return left;
    }

    // 실패를 센다. 이번 실패로 막혔으면 0, 아니면 계정+IP 의 지금까지 실패 수(1..MAX_FAILURES-1)
    public synchronized int recordFailure(String username, String ip) {
        Instant now = clock.instant();

        boolean ipBlocked = countInWindow(byIp.get(ipKey(ip), k -> new Entry()), now, IP_WINDOW, MAX_IP_FAILURES, null);
        boolean accountBlocked = countInWindow(byAccount.get(normalize(username), k -> new Entry()), now, ACCOUNT_WINDOW,
                MAX_ACCOUNT_FAILURES, ACCOUNT_BLOCK) && !isKnownIp(username, ip);

        Entry entry = byAccountIp.get(accountKey(username, ip), k -> new Entry());
        entry.failures++;
        if (entry.failures >= MAX_FAILURES) {
            block(entry, now);
            return 0;
        }
        return ipBlocked || accountBlocked ? 0 : entry.failures;
    }

    // 맞혔으면 그 계정+IP 의 실패를 지우고, 이 IP 를 주인의 IP 로 기억한다
    // (IP 전체·계정 전체 기록은 남긴다 — 한 계정만 맞히며 다른 계정을 계속 두드리는 것을 막게)
    public void recordSuccess(String username, String ip) {
        byAccountIp.invalidate(accountKey(username, ip));
        knownIps.get(normalize(username), k -> ConcurrentHashMap.newKeySet()).add(ipKey(ip));
    }

    // 비밀번호 재설정: 그 계정의 모든 IP 막힘과 계정 전체 막힘을 푼다
    public void clearAccount(String username) {
        String prefix = normalize(username) + "|";
        byAccountIp.asMap().keySet().removeIf(key -> key.startsWith(prefix));
        byAccount.invalidate(normalize(username));
    }

    // 로그인된 화면에서 현재 비밀번호를 다시 확인한다 (비밀번호·이메일 변경, 탈퇴). 사용자마다 5번 틀리면 15분 동안
    // 확인 자체를 막는다 — 잠깐 비운 자리의 화면이나 새어 나간 토큰으로 비밀번호를 끝없이 맞혀 보지 못하게.
    // 막혀 있으면 TooManyRequestsException, 아니면 matches 를 불러 결과를 세고 그대로 돌려준다 (맞히면 횟수를 지운다)
    public boolean recheckPassword(Long userId, BooleanSupplier matches) {
        Entry entry = recheckByUser.get(userId, k -> new Entry());
        synchronized (entry) {
            Duration left = remaining(entry, clock.instant());
            if (left != null) {
                throw new TooManyRequestsException("비밀번호를 여러 번 틀렸습니다. %d분 뒤에 다시 시도해주세요.".formatted(minutes(left)));
            }
        }
        boolean matched = matches.getAsBoolean();
        synchronized (entry) {
            if (matched) {
                entry.failures = 0;
            } else if (++entry.failures >= MAX_RECHECK_FAILURES) {
                entry.failures = 0;
                entry.blockedUntil = clock.instant().plus(RECHECK_BLOCK);
            }
        }
        return matched;
    }

    // 창(window) 안의 실패를 세고, 한도에 닿으면 막는다. fixedBlock 이 null 이면 되풀이할수록 길게 막는다. 이번에 막혔으면 true
    private static boolean countInWindow(Entry entry, Instant now, Duration window, int max, Duration fixedBlock) {
        if (entry.windowStart == null || !now.isBefore(entry.windowStart.plus(window))) {
            entry.windowStart = now;
            entry.failures = 0;
        }
        entry.failures++;
        if (entry.failures < max) return false;
        if (fixedBlock == null) {
            block(entry, now);
        } else {
            entry.failures = 0;
            entry.windowStart = null;
            entry.blockedUntil = now.plus(fixedBlock);
        }
        return true;
    }

    private static void block(Entry entry, Instant now) {
        entry.strikes++;
        entry.failures = 0;
        entry.windowStart = null;
        // 15분 → 30분 → 1시간 … (최대 24시간)
        Duration length = FIRST_BLOCK.multipliedBy(1L << Math.min(entry.strikes - 1, 10));
        entry.blockedUntil = now.plus(length.compareTo(MAX_BLOCK) > 0 ? MAX_BLOCK : length);
    }

    private boolean isKnownIp(String username, String ip) {
        Set<String> ips = knownIps.getIfPresent(normalize(username));
        return ips != null && ips.contains(ipKey(ip));
    }

    private static Duration remaining(Entry entry, Instant now) {
        if (entry == null || entry.blockedUntil == null || !now.isBefore(entry.blockedUntil)) return null;
        return Duration.between(now, entry.blockedUntil);
    }

    private static Duration longer(Duration a, Duration b) {
        if (a == null) return b;
        if (b == null) return a;
        return a.compareTo(b) >= 0 ? a : b;
    }

    static long minutes(Duration left) {
        return left == null ? 1 : Math.max(1, (left.toSeconds() + 59) / 60);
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
