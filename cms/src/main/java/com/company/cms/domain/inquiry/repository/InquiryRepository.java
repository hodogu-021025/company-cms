package com.company.cms.domain.inquiry.repository;

import com.company.cms.domain.inquiry.entity.Inquiry;
import com.company.cms.domain.inquiry.entity.InquiryStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface InquiryRepository extends JpaRepository<Inquiry, Long> {

    // assignedUser/answers를 즉시 로딩: 트랜잭션 종료 후 접근해도 LazyInitializationException이 나지 않도록 함
    @Query("""
        SELECT DISTINCT i FROM Inquiry i
        LEFT JOIN FETCH i.assignedUser
        LEFT JOIN FETCH i.answers a
        LEFT JOIN FETCH a.author
        WHERE i.id = :id
        """)
    Optional<Inquiry> findByIdWithDetails(@Param("id") Long id);

    @Query("SELECT i FROM Inquiry i LEFT JOIN FETCH i.assignedUser WHERE i.status = :status")
    List<Inquiry> findByStatus(@Param("status") InquiryStatus status);

    @Query("SELECT i FROM Inquiry i LEFT JOIN FETCH i.assignedUser WHERE i.assignedUser.id = :userId")
    List<Inquiry> findByAssignedUserId(@Param("userId") Long userId);

    // REQ-STAT-02: 최근 N일간 일별 문의 접수 건수
    @Query("""
        SELECT FUNCTION('DATE', i.createdAt), COUNT(i)
        FROM Inquiry i
        WHERE i.createdAt >= :from
        GROUP BY FUNCTION('DATE', i.createdAt)
        ORDER BY FUNCTION('DATE', i.createdAt)
        """)
    List<Object[]> countDailyInquiries(@Param("from") LocalDateTime from);
}
