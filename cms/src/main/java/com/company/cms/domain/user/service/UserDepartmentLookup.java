package com.company.cms.domain.user.service;

import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.stereotype.Component;

// 사용자 부서 이름. 로그인 토큰에는 부서가 없어 채용 관리처럼 부서로 범위를 정하는 요청마다 원격 DB 를 읽게 되므로 캐시한다.
// 부서 배정·부서 이름 변경(DepartmentService)이 즉시 지우고, 5분 만료(application.yml)는 빠뜨렸을 때의 안전망이다.
// 부서가 없으면 null 도 그대로 캐시한다
@Component
@RequiredArgsConstructor
public class UserDepartmentLookup {

    public static final String CACHE = "userDepartments";

    private final UserRepository userRepository;
    private final CacheManager cacheManager;

    @Cacheable(cacheNames = CACHE, key = "#userId")
    public String departmentOf(Long userId) {
        return userRepository.findById(userId).map(User::getDepartment).orElse(null);
    }

    // 부서 값을 바꾼 트랜잭션이 커밋된 뒤에 비운다. 커밋 전에 비우면 그 사이 다른 요청이 옛 값을 다시 캐시할 수 있다
    public void evictAfterCommit(Long userId) {
        afterCommit(() -> cache().evict(userId));
    }

    // 부서 이름이 바뀌면 그 부서 사람 전원의 값이 바뀌므로 통째로 비운다
    public void evictAllAfterCommit() {
        afterCommit(() -> cache().clear());
    }

    private Cache cache() {
        Cache cache = cacheManager.getCache(CACHE);
        if (cache == null) throw new IllegalStateException("캐시가 없습니다: " + CACHE);
        return cache;
    }

    private static void afterCommit(Runnable task) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    task.run();
                }
            });
        } else {
            task.run();
        }
    }
}
