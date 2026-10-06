package com.company.cms.domain.leave.repository;

import com.company.cms.domain.leave.dto.LeaveYearStats;
import com.company.cms.domain.leave.entity.LeaveRequest;
import com.company.cms.domain.leave.entity.LeaveStatus;
import com.company.cms.domain.leave.entity.LeaveStep;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface LeaveRequestRepository extends JpaRepository<LeaveRequest, Long> {

    // 계정을 지울 수 있는지: 휴가 기록이 있으면 지우지 않고 잠근다
    boolean existsByUserId(Long userId);

    @Query(value = "SELECT l FROM LeaveRequest l JOIN FETCH l.user LEFT JOIN FETCH l.teamLead LEFT JOIN FETCH l.admin WHERE l.user.id = :userId ORDER BY l.id DESC",
            countQuery = "SELECT COUNT(l) FROM LeaveRequest l WHERE l.user.id = :userId")
    Page<LeaveRequest> findMine(@Param("userId") Long userId, Pageable pageable);

    @Query("SELECT l FROM LeaveRequest l JOIN FETCH l.user LEFT JOIN FETCH l.teamLead LEFT JOIN FETCH l.admin WHERE l.id = :id")
    Optional<LeaveRequest> findDetail(@Param("id") Long id);

    // 같은 사람의 진행 중·승인된 신청과 날짜가 겹치는지
    @Query("""
        SELECT COUNT(l) > 0 FROM LeaveRequest l
        WHERE l.user.id = :userId AND l.status IN (:activeStatuses)
          AND l.startDate <= :end AND l.endDate >= :start
        """)
    boolean existsOverlap(@Param("userId") Long userId, @Param("start") LocalDate start, @Param("end") LocalDate end,
                          @Param("activeStatuses") List<LeaveStatus> activeStatuses);

    // 그 해의 집계를 한 번에: 승인 대기 중인 연차·반차 일수(잔여에서 미리 뺀다), 승인 대기 건수, 최종 승인 건수.
    // 셋 다 같은 사람·같은 해의 행을 보므로 따로 세 번 세지 않는다. COUNT 는 NULL 을 세지 않아 조건에 안 맞는 행은 빠진다
    @Query("""
        SELECT new com.company.cms.domain.leave.dto.LeaveYearStats(
            COALESCE(SUM(CASE WHEN l.status = com.company.cms.domain.leave.entity.LeaveStatus.PENDING AND l.type IN (:annualTypes) THEN l.days END), 0),
            COUNT(CASE WHEN l.status = com.company.cms.domain.leave.entity.LeaveStatus.PENDING THEN 1 END),
            COUNT(CASE WHEN l.status = com.company.cms.domain.leave.entity.LeaveStatus.APPROVED THEN 1 END))
        FROM LeaveRequest l
        WHERE l.user.id = :userId AND l.startDate >= :from AND l.startDate <= :to
        """)
    LeaveYearStats yearStats(@Param("userId") Long userId, @Param("from") LocalDate from, @Param("to") LocalDate to,
                             @Param("annualTypes") List<com.company.cms.domain.leave.entity.LeaveType> annualTypes);

    // 팀장 차례인 신청 중 그 부서 사람 것 (오래된 순)
    @Query("""
        SELECT l FROM LeaveRequest l JOIN FETCH l.user u
        WHERE l.status = com.company.cms.domain.leave.entity.LeaveStatus.PENDING AND l.step = :step
          AND u.department = :department
        ORDER BY l.id ASC
        """)
    List<LeaveRequest> findPendingByStepAndDepartment(@Param("step") LeaveStep step, @Param("department") String department);

    @Query("""
        SELECT l FROM LeaveRequest l JOIN FETCH l.user u LEFT JOIN FETCH l.teamLead
        WHERE l.status = com.company.cms.domain.leave.entity.LeaveStatus.PENDING AND l.step = :step
        ORDER BY l.id ASC
        """)
    List<LeaveRequest> findPendingByStep(@Param("step") LeaveStep step);

    // 내가 낸 진행 중 신청 (인트라넷 알림 카드의 "내 휴가 신청" 승인 현황). 시작일이 가까운 순, 쿼리 한 번
    @Query("""
        SELECT l FROM LeaveRequest l JOIN FETCH l.user LEFT JOIN FETCH l.teamLead LEFT JOIN FETCH l.admin
        WHERE l.user.id = :userId AND l.status = com.company.cms.domain.leave.entity.LeaveStatus.PENDING
        ORDER BY l.startDate ASC, l.id ASC
        """)
    List<LeaveRequest> findMyPending(@Param("userId") Long userId);

    // 월별 근태 표에 표시할 승인된 휴가
    @Query("""
        SELECT l FROM LeaveRequest l
        WHERE l.user.id = :userId AND l.status = com.company.cms.domain.leave.entity.LeaveStatus.APPROVED
          AND l.startDate <= :to AND l.endDate >= :from
        ORDER BY l.startDate ASC
        """)
    List<LeaveRequest> findApprovedBetween(@Param("userId") Long userId, @Param("from") LocalDate from, @Param("to") LocalDate to);

    // 팀 근태: 여러 사람의 승인된 휴가를 한 번에
    @Query("""
        SELECT l FROM LeaveRequest l
        WHERE l.user.id IN :userIds AND l.status = com.company.cms.domain.leave.entity.LeaveStatus.APPROVED
          AND l.startDate <= :to AND l.endDate >= :from
        """)
    List<LeaveRequest> findApprovedBetweenForUsers(@Param("userIds") Collection<Long> userIds,
                                                   @Param("from") LocalDate from, @Param("to") LocalDate to);

    // 일정표 달력에 얹을 휴가: 내 것은 대기 중인 것까지, 같은 부서 사람은 승인된 것만
    @Query("""
        SELECT l FROM LeaveRequest l JOIN FETCH l.user u
        WHERE l.startDate <= :to AND l.endDate >= :from
          AND (
            (u.id = :userId AND l.status IN (com.company.cms.domain.leave.entity.LeaveStatus.PENDING,
                                             com.company.cms.domain.leave.entity.LeaveStatus.APPROVED))
            OR (:department IS NOT NULL AND u.department = :department AND u.id <> :userId
                AND l.status = com.company.cms.domain.leave.entity.LeaveStatus.APPROVED)
          )
        ORDER BY l.startDate ASC, l.id ASC
        """)
    List<LeaveRequest> findCalendarBetween(@Param("userId") Long userId, @Param("department") String department,
                                           @Param("from") LocalDate from, @Param("to") LocalDate to);

    // 관리자용: 승인된 휴가는 부서와 상관없이 모두 본다. 대기 중인 것은 여전히 본인 것만
    @Query("""
        SELECT l FROM LeaveRequest l JOIN FETCH l.user u
        WHERE l.startDate <= :to AND l.endDate >= :from
          AND (l.status = com.company.cms.domain.leave.entity.LeaveStatus.APPROVED
               OR (u.id = :userId AND l.status = com.company.cms.domain.leave.entity.LeaveStatus.PENDING))
        ORDER BY l.startDate ASC, l.id ASC
        """)
    List<LeaveRequest> findCalendarForAdminBetween(@Param("userId") Long userId,
                                                   @Param("from") LocalDate from, @Param("to") LocalDate to);

    List<LeaveRequest> findAllByUserId(Long userId);

    // 신청자 번호만 (엔티티를 읽지 않는다 — 신청자 행을 잠근 뒤에 신청을 새로 읽으려고)
    @Query("SELECT l.user.id FROM LeaveRequest l WHERE l.id = :id")
    Optional<Long> findOwnerId(@Param("id") Long id);

    // 그 해에 걸친 승인 대기 연차·반차 (잔여에서 미리 뺀다. 연말을 걸친 신청은 그 해 몫만 센다)
    @Query("""
        SELECT l FROM LeaveRequest l
        WHERE l.user.id = :userId AND l.status = com.company.cms.domain.leave.entity.LeaveStatus.PENDING
          AND l.type IN (:annualTypes) AND l.startDate <= :to AND l.endDate >= :from
        """)
    List<LeaveRequest> findPendingAnnualOverlapping(@Param("userId") Long userId, @Param("from") LocalDate from, @Param("to") LocalDate to,
                                                    @Param("annualTypes") List<com.company.cms.domain.leave.entity.LeaveType> annualTypes);

    // 그날 승인된 반차 종류 (지각·조퇴 기준을 옮긴다)
    @Query("""
        SELECT l.type FROM LeaveRequest l
        WHERE l.user.id = :userId AND l.status = com.company.cms.domain.leave.entity.LeaveStatus.APPROVED
          AND l.type IN (com.company.cms.domain.leave.entity.LeaveType.HALF_AM, com.company.cms.domain.leave.entity.LeaveType.HALF_PM)
          AND l.startDate = :date
        """)
    List<com.company.cms.domain.leave.entity.LeaveType> findApprovedHalfDayTypes(@Param("userId") Long userId, @Param("date") LocalDate date);
}
