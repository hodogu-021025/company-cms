package com.company.cms.domain.user.service;

import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Component;

// 사용자 부서 이름. 로그인 토큰에는 부서가 없어 채용 관리처럼 부서로 범위를 정하는 요청마다 원격 DB 를 읽게 되므로 캐시한다.
// 부서 배정·부서 이름 변경(DepartmentService)이 즉시 지우고, 5분 만료(application.yml)는 빠뜨렸을 때의 안전망이다.
// 부서가 없으면 null 도 그대로 캐시한다
@Component
@RequiredArgsConstructor
public class UserDepartmentLookup {

    public static final String CACHE = "userDepartments";

    private final UserRepository userRepository;

    @Cacheable(cacheNames = CACHE, key = "#userId")
    public String departmentOf(Long userId) {
        return userRepository.findById(userId).map(User::getDepartment).orElse(null);
    }
}
