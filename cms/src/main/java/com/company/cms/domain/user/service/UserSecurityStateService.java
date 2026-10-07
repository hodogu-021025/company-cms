package com.company.cms.domain.user.service;

import com.company.cms.domain.user.dto.UserSecurityState;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import com.company.cms.common.tx.AfterTransaction;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// JwtAuthenticationFilter가 매 요청마다 조회하는 "이 access token이 여전히 유효한가" 판단용 상태.
// 계정 상태, 마지막 비밀번호 변경 시각, 지금의 권한만 담아 가볍게 유지한다.
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserSecurityStateService {

    private static final String CACHE = "userSecurityState";

    private final UserRepository userRepository;
    private final CacheManager cacheManager;

    @Cacheable(cacheNames = CACHE, key = "#userId")
    public UserSecurityState getSecurityState(Long userId) {
        User user = userRepository.findByIdWithRoles(userId)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        java.util.Set<String> roles = user.getUserRoles().stream()
                .map(userRole -> userRole.getRole().getRoleName())
                .collect(java.util.stream.Collectors.toUnmodifiableSet());
        return new UserSecurityState(user.getStatus(), user.getPasswordChangedAt(), roles);
    }

    // 비밀번호 변경/계정 잠금/잠금해제/권한 부여·회수 등 이 상태에 영향을 주는 변경이 있을 때마다 반드시 호출해야 한다.
    // 캐시의 TTL(30초)에 기대지 말 것 — 그동안은 옛 상태로 요청이 계속 통과한다.
    // 지금 비우고, 트랜잭션 안이면 커밋 뒤에 한 번 더 비운다: 지금만 비우면 커밋 전에 들어온 다른 요청이 아직 바뀌기 전의
    // 상태(잠기기 전·강등 전)를 DB 에서 다시 읽어 캐시에 넣고, 그 옛 상태가 캐시 수명 동안 남았다
    public void evict(Long userId) {
        evictNow(userId);
        AfterTransaction.afterCommit(() -> evictNow(userId));
    }

    private void evictNow(Long userId) {
        Cache cache = cacheManager.getCache(CACHE);
        if (cache != null) cache.evict(userId);
    }
}
