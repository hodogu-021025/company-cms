package com.company.cms.domain.user.repository;

import com.company.cms.domain.user.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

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
}
