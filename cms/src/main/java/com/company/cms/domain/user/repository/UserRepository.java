package com.company.cms.domain.user.repository;

import com.company.cms.domain.user.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUsername(String username);

    boolean existsByUsername(String username);

    boolean existsByEmail(String email);

    // 관리자 목록 화면용: userRoles/role을 즉시 로딩해 N+1과 트랜잭션 종료 후 LazyInitializationException을 방지
    @Query("""
        SELECT DISTINCT u FROM User u
        LEFT JOIN FETCH u.userRoles ur
        LEFT JOIN FETCH ur.role
        ORDER BY u.id
        """)
    List<User> findAllWithRoles();

    // 사내 채팅 폴링 때마다 부른다. 엔티티를 읽어 오지 않고 한 컬럼만 바로 갱신한다.
    @Modifying(clearAutomatically = true)
    @Query("UPDATE User u SET u.lastSeenAt = :at WHERE u.id = :userId")
    int touchLastSeen(@Param("userId") Long userId, @Param("at") LocalDateTime at);
}
