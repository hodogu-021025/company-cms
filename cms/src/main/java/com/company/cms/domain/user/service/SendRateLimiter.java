package com.company.cms.domain.user.service;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;

// 같은 IP 에서 한 시간에 보낼 수 있는 인증 메일 수를 제한한다 (남의 메일함에 스팸처럼 쏟아붓는 것을 막는다).
// 메모리에만 두므로 재기동하면 초기화되고, 서버가 여럿이면 서버마다 따로 센다 — 이 규모에서는 충분하다
public class SendRateLimiter {

    private final int maxPerWindow;
    private final Cache<String, AtomicInteger> counts;

    public SendRateLimiter(int maxPerWindow, Duration window) {
        this.maxPerWindow = maxPerWindow;
        this.counts = Caffeine.newBuilder().expireAfterWrite(window).maximumSize(100_000).build();
    }

    // 한 번 더 보낼 수 있으면 세고 true, 한도를 넘었으면 false
    public boolean tryAcquire(String key) {
        AtomicInteger count = counts.get(key == null ? "" : key, k -> new AtomicInteger());
        return count.incrementAndGet() <= maxPerWindow;
    }
}
