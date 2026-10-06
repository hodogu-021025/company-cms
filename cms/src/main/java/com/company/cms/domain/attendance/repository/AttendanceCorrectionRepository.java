package com.company.cms.domain.attendance.repository;

import com.company.cms.domain.attendance.entity.AttendanceCorrection;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface AttendanceCorrectionRepository extends JpaRepository<AttendanceCorrection, Long> {

    // 계정을 지울 수 있는지: 근태 정정 기록이 있으면 지우지 않고 잠근다
    boolean existsByUserId(Long userId);

    // 내 요청 (최근 순). 결정한 사람 이름을 보여 주므로 함께 읽는다
    @Query(value = "SELECT c FROM AttendanceCorrection c LEFT JOIN FETCH c.decider WHERE c.user.id = :userId ORDER BY c.id DESC",
            countQuery = "SELECT COUNT(c) FROM AttendanceCorrection c WHERE c.user.id = :userId")
    Page<AttendanceCorrection> findMine(@Param("userId") Long userId, Pageable pageable);

    boolean existsByUserIdAndWorkDateAndStatus(Long userId, LocalDate workDate,
                                               com.company.cms.domain.attendance.entity.CorrectionStatus status);

    // 팀장: 같은 부서 사람의 결정할 요청 (본인 것 제외). 오래된 것부터
    @Query("""
        SELECT c FROM AttendanceCorrection c JOIN FETCH c.user u
        WHERE c.status = com.company.cms.domain.attendance.entity.CorrectionStatus.PENDING
          AND u.department = :department AND u.id <> :me
        ORDER BY c.id ASC
        """)
    List<AttendanceCorrection> findPendingInDepartment(@Param("department") String department, @Param("me") Long me);

    // 관리자: 모든 결정할 요청 (본인 것 제외)
    @Query("""
        SELECT c FROM AttendanceCorrection c JOIN FETCH c.user u
        WHERE c.status = com.company.cms.domain.attendance.entity.CorrectionStatus.PENDING AND u.id <> :me
        ORDER BY c.id ASC
        """)
    List<AttendanceCorrection> findAllPending(@Param("me") Long me);

    @Query("SELECT c FROM AttendanceCorrection c JOIN FETCH c.user WHERE c.id = :id")
    java.util.Optional<AttendanceCorrection> findDetail(@Param("id") Long id);
}
