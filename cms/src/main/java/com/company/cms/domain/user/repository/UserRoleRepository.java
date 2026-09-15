package com.company.cms.domain.user.repository;

import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.entity.UserRoleId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface UserRoleRepository extends JpaRepository<UserRole, UserRoleId> {

    // 어떤 역할을 가진 사용자들 (예: 관리자 전원)
    @Query("SELECT ur.user FROM UserRole ur WHERE ur.role.roleName = :roleName")
    List<User> findUsersByRole(@Param("roleName") String roleName);

    // 어떤 역할을 가진 특정 부서 사용자들 (예: 개발팀 팀장)
    @Query("SELECT ur.user FROM UserRole ur WHERE ur.role.roleName = :roleName AND ur.user.department = :department")
    List<User> findUsersByRoleAndDepartment(@Param("roleName") String roleName, @Param("department") String department);

    // 휴가 알림 카드를 함께 보는 사람: 관리자 전원 + 그 부서 팀장. 사용자 정보는 읽지 않고 id 만, 쿼리 한 번.
    // 부서가 없으면(null) 팀장 조건은 맞지 않아 관리자만 나온다
    @Query("""
        SELECT DISTINCT ur.user.id FROM UserRole ur
        WHERE ur.role.roleName = 'ROLE_ADMIN'
           OR (ur.role.roleName = 'ROLE_MANAGER' AND ur.user.department = :department)
        """)
    List<Long> findLeaveWatcherIds(@Param("department") String department);

    // 이 사용자에게 주어진 권한 중 하나라도 남아 있는지 (예: 권한 회수 뒤 인트라넷 권한이 남았는지)
    boolean existsByUser_IdAndRole_RoleNameIn(Long userId, Collection<String> roleNames);

    // 계정 삭제 시 권한 연결을 먼저 지운다 (user_roles.user_id FK)
    @Modifying
    @Query("DELETE FROM UserRole ur WHERE ur.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);
}
