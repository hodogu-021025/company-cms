package com.company.cms.domain.user.repository;

import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.entity.UserRoleId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface UserRoleRepository extends JpaRepository<UserRole, UserRoleId> {

    // 휴가 알림 카드를 함께 보는 사람: 관리자 전원 + 그 부서 팀장. 사용자 정보는 읽지 않고 id 만, 쿼리 한 번.
    // 부서가 없으면(null) 팀장 조건은 맞지 않아 관리자만 나온다
    @Query("""
        SELECT DISTINCT ur.user.id FROM UserRole ur
        WHERE ur.role.roleName = 'ROLE_ADMIN'
           OR (ur.role.roleName = 'ROLE_MANAGER' AND ur.user.department = :department)
        """)
    List<Long> findLeaveWatcherIds(@Param("department") String department);

    // 이 상태(사용 중)의 사용자에게 이 권한 중 하나라도 있는지. 채팅 상대 확인에 쓴다 (쿼리 한 번)
    @Query("""
        SELECT COUNT(ur) > 0 FROM UserRole ur
        WHERE ur.user.id = :userId AND ur.role.roleName IN :roleNames AND ur.user.status = :status
        """)
    boolean existsActiveWithRoles(@Param("userId") Long userId, @Param("roleNames") Collection<String> roleNames,
                                  @Param("status") com.company.cms.domain.user.entity.UserStatus status);

    // 이 사용자에게 주어진 권한 중 하나라도 남아 있는지 (예: 권한 회수 뒤 인트라넷 권한이 남았는지)
    boolean existsByUser_IdAndRole_RoleNameIn(Long userId, Collection<String> roleNames);

    // 이 사용자가 가진 권한 이름들 (계정 관리의 등급 변경)
    @Query("SELECT ur.role.roleName FROM UserRole ur WHERE ur.user.id = :userId")
    List<String> findRoleNamesByUserId(@Param("userId") Long userId);

    // 계정 삭제 시 권한 연결을 먼저 지운다 (user_roles.user_id FK)
    @Modifying
    @Query("DELETE FROM UserRole ur WHERE ur.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);
}
