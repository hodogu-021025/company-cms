package com.company.cms.domain.inquiry.repository;

import com.company.cms.domain.inquiry.entity.Inquiry;
import com.company.cms.domain.inquiry.entity.InquiryStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface InquiryRepository extends JpaRepository<Inquiry, Long> {

    // assignedUser/answers를 즉시 로딩: 트랜잭션 종료 후 접근해도 LazyInitializationException이 나지 않도록 함
    // answers와 attachments를 한 쿼리에서 함께 JOIN FETCH하면 Hibernate가 컬렉션(bag) 두 개를
    // 동시에 fetch하지 못해 MultipleBagFetchException이 나므로, attachments는
    // InquiryService.getInquiry()에서 Hibernate.initialize()로 별도로 채운다.
    @Query("""
        SELECT DISTINCT i FROM Inquiry i
        LEFT JOIN FETCH i.assignedUser
        LEFT JOIN FETCH i.answers a
        LEFT JOIN FETCH a.author
        WHERE i.id = :id
        """)
    Optional<Inquiry> findByIdWithDetails(@Param("id") Long id);

    // 목록은 페이지 단위로 읽는다. JOIN FETCH 가 붙은 쿼리는 Spring Data 가 count 쿼리를 자동으로 만들지 못하므로
    // countQuery 를 따로 준다. 정렬은 Pageable(createdAt DESC)에서 붙는다.
    @Query(value = "SELECT i FROM Inquiry i LEFT JOIN FETCH i.assignedUser WHERE i.status = :status",
            countQuery = "SELECT COUNT(i) FROM Inquiry i WHERE i.status = :status")
    Page<Inquiry> findPageByStatus(@Param("status") InquiryStatus status, Pageable pageable);

    @Query(value = "SELECT i FROM Inquiry i LEFT JOIN FETCH i.assignedUser",
            countQuery = "SELECT COUNT(i) FROM Inquiry i")
    Page<Inquiry> findPage(Pageable pageable);

    @Query("SELECT i FROM Inquiry i LEFT JOIN FETCH i.assignedUser WHERE i.assignedUser.id = :userId")
    List<Inquiry> findByAssignedUserId(@Param("userId") Long userId);

    // submittedByUser는 로그인 필수 정책 도입 이전에 등록된 문의에는 없을 수 있어, 그런 과거 문의도
    // 계속 보이도록 이메일 일치를 함께 OR로 둔다. 다만 로그인 상태에서 문의 폼의 이메일을 다른 사람
    // 것으로 바꿔 제출해도 그 사람의 "My 문의"에 잘못 섞이지 않도록, 신규 문의는 submittedByUser를
    // 우선 기준으로 삼는다(InquiryService.createInquiry에서 항상 채워 넣음).
    @Query("""
        SELECT i FROM Inquiry i LEFT JOIN FETCH i.assignedUser
        WHERE i.submittedByUser.id = :userId
           OR (i.submittedByUser IS NULL AND i.email = :email)
        ORDER BY i.createdAt DESC
        """)
    List<Inquiry> findMine(@Param("userId") Long userId, @Param("email") String email);

    @Query("""
        SELECT i FROM Inquiry i LEFT JOIN FETCH i.assignedUser
        WHERE (i.submittedByUser.id = :userId
           OR (i.submittedByUser IS NULL AND i.email = :email))
           AND i.status = :status
        ORDER BY i.createdAt DESC
        """)
    List<Inquiry> findMineByStatus(@Param("userId") Long userId, @Param("email") String email, @Param("status") InquiryStatus status);

    // REQ-STAT-02: 최근 N일간 일별 문의 접수 건수
    @Query("""
        SELECT FUNCTION('DATE', i.createdAt), COUNT(i)
        FROM Inquiry i
        WHERE i.createdAt >= :from
        GROUP BY FUNCTION('DATE', i.createdAt)
        ORDER BY FUNCTION('DATE', i.createdAt)
        """)
    List<Object[]> countDailyInquiries(@Param("from") LocalDateTime from);

    // 계정 삭제 시 문의는 남기고 사람 연결만 끊는다 (두 컬럼 모두 NULL 허용)
    @Modifying
    @Query("UPDATE Inquiry i SET i.assignedUser = NULL WHERE i.assignedUser.id = :userId")
    int detachAssignedUser(@Param("userId") Long userId);

    @Modifying
    @Query("UPDATE Inquiry i SET i.submittedByUser = NULL WHERE i.submittedByUser.id = :userId")
    int detachSubmittedByUser(@Param("userId") Long userId);
}
