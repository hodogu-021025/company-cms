package com.company.cms.domain.user.service;

import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Component;

import java.time.LocalDate;

// 사용자 입사일(계정 생성일). 월 근태의 결근 계산에 쓰는데, 바뀌지 않는 값이라 월 근태를 열 때마다 사용자 행을 다시 읽지 않게 캐시한다.
// 지운 계정의 항목이 남아도 그 id 로 다시 묻는 일이 없어 문제되지 않는다 (만료는 application.yml 의 공통 설정)
@Component
@RequiredArgsConstructor
public class UserJoinDateLookup {

    public static final String CACHE = "userJoinDates";

    private final UserRepository userRepository;

    @Cacheable(cacheNames = CACHE, key = "#userId")
    public LocalDate joinedOn(Long userId) {
        return userRepository.findById(userId)
                .map(User::getCreatedAt)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."))
                .toLocalDate();
    }
}
