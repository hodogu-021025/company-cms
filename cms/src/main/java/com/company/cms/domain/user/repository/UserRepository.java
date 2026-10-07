package com.company.cms.domain.user.repository;

import com.company.cms.domain.department.dto.DepartmentMemberRow;
import com.company.cms.domain.messenger.dto.ChatUserRow;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUsername(String username);

    // 로그인·refresh 는 토큰에 넣을 역할까지 바로 필요하다. 사용자·역할을 한 번에 읽는다 (따로 읽으면 2~3 왕복)
    @Query("SELECT u FROM User u LEFT JOIN FETCH u.userRoles ur LEFT JOIN FETCH ur.role WHERE u.username = :username")
    Optional<User> findByUsernameWithRoles(@Param("username") String username);

    @Query("SELECT u FROM User u LEFT JOIN FETCH u.userRoles ur LEFT JOIN FETCH ur.role WHERE u.id = :id")
    Optional<User> findByIdWithRoles(@Param("id") Long id);

    boolean existsByUsername(String username);

    boolean existsByEmail(String email);

    // 아이디 찾기·비밀번호 재설정: 이메일로 계정을 찾는다 (이메일은 UNIQUE)
    Optional<User> findByEmailIgnoreCase(String email);

    // 사용자 행 전체 대신 이메일만 (내 문의 목록이 옛 문의를 이메일로 보조 매칭할 때)
    @Query("SELECT u.email FROM User u WHERE u.id = :id")
    Optional<String> findEmailById(@Param("id") Long id);

    // 사용자 행 전체 대신 부서 이름만 (휴가 달력·승인함이 같은 부서를 찾을 때). 부서가 없거나 사용자가 없으면 빈 값
    @Query("SELECT u.department FROM User u WHERE u.id = :id")
    Optional<String> findDepartmentById(@Param("id") Long id);

    // 관리자 목록 화면용: userRoles/role을 즉시 로딩해 N+1과 트랜잭션 종료 후 LazyInitializationException을 방지
    @Query("""
        SELECT DISTINCT u FROM User u
        LEFT JOIN FETCH u.userRoles ur
        LEFT JOIN FETCH ur.role
        ORDER BY u.id
        """)
    List<User> findAllWithRoles();

    // 조직도·내 부서: 직원 역할이 하나라도 있는 사람의 필요한 컬럼과 역할 이름만 (사용자당 역할 수만큼 행).
    // 사용자 엔티티와 역할 컬렉션을 통째로 읽던 것을 대신한다 — 회원(ROLE_MEMBER)만 있는 계정은 아예 오지 않는다
    String STAFF_MEMBER_ROWS = """
        SELECT new com.company.cms.domain.department.dto.DepartmentMemberRow(
            u.id, u.fullName, u.email, u.phoneNumber, u.department, u.status, u.lastSeenAt, u.lastLoginAt, r.roleName)
        FROM User u JOIN u.userRoles ur JOIN ur.role r
        WHERE r.roleName IN :staffRoles
        """;
    // 직원에게 보이는 조직도·내 부서는 사용 중인 계정만 (잠기거나 비활성화된 퇴사자의 연락처가 계속 보이지 않게. 메신저와 같은 기준)
    String ACTIVE_ONLY = " AND u.status = com.company.cms.domain.user.entity.UserStatus.ACTIVE";

    @Query(STAFF_MEMBER_ROWS + ACTIVE_ONLY + " ORDER BY u.id")
    List<DepartmentMemberRow> findStaffMemberRows(@Param("staffRoles") Collection<String> staffRoles);

    // 부서 관리(관리자): 잠긴·비활성 계정도 부서에 남아 있으면 옮기거나 지울 수 있게 모두 본다
    @Query(STAFF_MEMBER_ROWS + " ORDER BY u.id")
    List<DepartmentMemberRow> findAllStaffMemberRows(@Param("staffRoles") Collection<String> staffRoles);

    @Query(STAFF_MEMBER_ROWS + ACTIVE_ONLY + " AND u.department = :department ORDER BY u.id")
    List<DepartmentMemberRow> findStaffMemberRowsByDepartment(@Param("staffRoles") Collection<String> staffRoles,
                                                              @Param("department") String department);

    // 부서 삭제 판단: 그 부서에 남은 직원 수 (상태와 무관). 관리 화면의 인원(findAllStaffMemberRows)과 같은 기준이라
    // 화면은 0명인데 서버가 "1명이 있다"며 거절하는 일이 없다
    @Query("""
        SELECT COUNT(DISTINCT u.id) FROM User u JOIN u.userRoles ur JOIN ur.role r
        WHERE u.department = :department AND r.roleName IN :staffRoles
        """)
    long countStaffByDepartment(@Param("department") String department, @Param("staffRoles") Collection<String> staffRoles);

    // 팀 근태: 직원 역할이 있는 사람마다 한 행 (역할이 여러 개여도 한 번만). 이름순
    String TEAM_MEMBER_ROWS = """
        SELECT new com.company.cms.domain.attendance.dto.TeamMemberRow(u.id, u.fullName, u.department, u.createdAt)
        FROM User u
        WHERE EXISTS (SELECT 1 FROM UserRole ur WHERE ur.user = u AND ur.role.roleName IN :staffRoles)
        """;

    @Query(TEAM_MEMBER_ROWS + " ORDER BY u.department, u.fullName, u.id")
    List<com.company.cms.domain.attendance.dto.TeamMemberRow> findTeamMemberRows(@Param("staffRoles") Collection<String> staffRoles);

    @Query(TEAM_MEMBER_ROWS + " AND u.department = :department ORDER BY u.fullName, u.id")
    List<com.company.cms.domain.attendance.dto.TeamMemberRow> findTeamMemberRowsByDepartment(@Param("staffRoles") Collection<String> staffRoles,
                                                                                               @Param("department") String department);

    // 사내 채팅 폴링 때마다 부른다. 엔티티를 읽어 오지 않고 한 컬럼만 바로 갱신하되, 최근(staleBefore 이후)에
    // 이미 갱신했으면 아무 행도 바꾸지 않아 원격 DB 에 쓰기 비용이 들지 않는다.
    // 부서 이름이 바뀌면 그 부서 사람들의 부서 문자열도 따라간다
    @Modifying(clearAutomatically = true)
    @Query("UPDATE User u SET u.department = :to WHERE u.department = :from")
    int renameDepartment(@Param("from") String from, @Param("to") String to);

    long countByDepartment(String department);

    // 한 사람의 휴가 신청·승인·취소를 차례로 처리하려고 그 사람 행을 잠근다 (연차 잔여 lost update·중복 신청·동시 승인/취소 방지)
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM User u WHERE u.id = :id")
    Optional<User> findAndLockById(@Param("id") Long id);

    // 관리자 통계: 최근 N일간 일별 가입 수 (알림 봇 같은 시스템 계정은 뺀다)
    @Query("""
        SELECT FUNCTION('DATE', u.createdAt), COUNT(u) FROM User u
        WHERE u.createdAt >= :from AND u.username <> :excluded
        GROUP BY FUNCTION('DATE', u.createdAt)
        ORDER BY FUNCTION('DATE', u.createdAt)
        """)
    java.util.List<Object[]> countDailySignups(@Param("from") java.time.LocalDateTime from, @Param("excluded") String excludedUsername);

    // 관리자 통계: 구독 중인 계정 수 (플랜별)
    @Query("SELECT u.plan, COUNT(u) FROM User u WHERE u.plan <> com.company.cms.domain.user.entity.SubscriptionPlan.FREE GROUP BY u.plan")
    java.util.List<Object[]> countSubscriptionsByPlan();

    long countByUsernameNot(String username);

    // 이용 기간이 끝나 자동 갱신 결제를 할 구독 (BillingService.renewDue)
    @Query("SELECT u.id FROM User u WHERE u.plan <> com.company.cms.domain.user.entity.SubscriptionPlan.FREE AND u.subscriptionEndsAt <= :now")
    java.util.List<Long> findSubscriptionsEndingBy(@Param("now") java.time.LocalDateTime now);

    // 그 부서에 (본인 말고) 사용 중인 팀장이 있는지. 없으면 휴가 1차 승인을 할 사람이 없어 관리자 단계로 보낸다
    @Query("""
        SELECT COUNT(u) > 0 FROM User u JOIN u.userRoles ur
        WHERE ur.role.roleName = 'ROLE_MANAGER' AND u.department = :department AND u.id <> :excludeUserId
          AND u.status = com.company.cms.domain.user.entity.UserStatus.ACTIVE
        """)
    boolean existsActiveManagerInDepartment(@Param("department") String department, @Param("excludeUserId") Long excludeUserId);

    // 사용 중인 팀장이 있는 부서들 (관리자 승인함이 팀장 없는 부서의 대기 신청을 가려내는 데 쓴다)
    @Query("""
        SELECT DISTINCT u.department FROM User u JOIN u.userRoles ur
        WHERE ur.role.roleName = 'ROLE_MANAGER' AND u.department IS NOT NULL
          AND u.status = com.company.cms.domain.user.entity.UserStatus.ACTIVE
        """)
    java.util.Set<String> findDepartmentsWithActiveManager();

    @Modifying(clearAutomatically = true)
    @Query("UPDATE User u SET u.lastSeenAt = :at WHERE u.id = :userId AND (u.lastSeenAt IS NULL OR u.lastSeenAt < :staleBefore)")
    int touchLastSeen(@Param("userId") Long userId, @Param("at") LocalDateTime at, @Param("staleBefore") LocalDateTime staleBefore);

    // 인트라넷 스트림에 연결된 사람들의 접속 시각을 한 번에 갱신한다 (StreamPresenceUpdater). 사람 수와 무관하게 UPDATE 한 번
    @Modifying(clearAutomatically = true)
    @Query("UPDATE User u SET u.lastSeenAt = :at WHERE u.id IN :userIds AND (u.lastSeenAt IS NULL OR u.lastSeenAt < :staleBefore)")
    int touchLastSeenAll(@Param("userIds") Collection<Long> userIds, @Param("at") LocalDateTime at, @Param("staleBefore") LocalDateTime staleBefore);

    // 사내 채팅의 대화 상대 목록: 나를 뺀 활성 직원·관리자를 이름순으로. 권한 컬렉션까지 딸린 엔티티 대신
    // 필요한 컬럼만 프로젝션해서 사용자가 많아도 쿼리 한 번, 데이터도 적게 가져온다.
    @Query("""
        SELECT DISTINCT new com.company.cms.domain.messenger.dto.ChatUserRow(u.id, u.fullName, u.department, u.lastSeenAt, u.lastLoginAt)
        FROM User u JOIN u.userRoles ur JOIN ur.role r
        WHERE r.roleName IN :roleNames AND u.status = :status AND u.id <> :excludeUserId
        ORDER BY u.fullName
        """)
    List<ChatUserRow> findChatUsers(@Param("roleNames") Collection<String> roleNames,
                                    @Param("status") UserStatus status,
                                    @Param("excludeUserId") Long excludeUserId);
}
