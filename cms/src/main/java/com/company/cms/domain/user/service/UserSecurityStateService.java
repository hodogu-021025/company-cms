package com.company.cms.domain.user.service;

import com.company.cms.domain.user.dto.UserSecurityState;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// JwtAuthenticationFilter가 매 요청마다 조회하는 "이 access token이 여전히 유효한가" 판단용 상태.
// 계정 잠금 여부와 마지막 비밀번호 변경 시각만 담아 가볍게 유지한다.
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserSecurityStateService {

    private final UserRepository userRepository;

    @Cacheable(cacheNames = "userSecurityState", key = "#userId")
    public UserSecurityState getSecurityState(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        return new UserSecurityState(user.getStatus(), user.getPasswordChangedAt());
    }

    // 비밀번호 변경/계정 잠금/잠금해제 등 이 상태에 영향을 주는 변경이 있을 때마다 반드시 호출해야 한다.
    // 캐시의 TTL(30초)에 기대지 말 것 — 그동안은 옛 상태로 요청이 계속 통과한다.
    @CacheEvict(cacheNames = "userSecurityState", key = "#userId")
    public void evict(Long userId) {
    }
}
