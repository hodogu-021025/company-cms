package com.company.cms.domain.billing;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    // 내 결제 내역 (최신이 먼저)
    Page<Payment> findAllByUserIdOrderByIdDesc(Long userId, Pageable pageable);

    Optional<Payment> findByIdAndUserId(Long id, Long userId);

    // 관리자 결제 관리 (최신이 먼저). kind 가 null 이면 전부, q 는 주문번호·구매자 이름·이메일 일부
    // (q 는 FulltextQuery.escapeLike 로 %·_ 를 이스케이프해 넘긴다)
    @Query("""
            SELECT p FROM Payment p
            WHERE (:kind IS NULL OR p.kind = :kind)
              AND (:q IS NULL OR p.orderId LIKE CONCAT('%', :q, '%') ESCAPE '!' OR p.buyerName LIKE CONCAT('%', :q, '%') ESCAPE '!'
                   OR p.buyerEmail LIKE CONCAT('%', :q, '%') ESCAPE '!')
            ORDER BY p.id DESC""")
    Page<Payment> search(@Param("kind") Payment.Kind kind, @Param("q") String q, Pageable pageable);

    // 그 사람의 마지막 결제 (지금 이용 기간을 덮는 결제를 찾는다)
    Optional<Payment> findFirstByUserIdAndKindOrderByIdDesc(Long userId, Payment.Kind kind);

    // 이 결제를 이미 환불했는지
    boolean existsByOriginalPaymentId(Long originalPaymentId);

    // 이 결제의 환불 (결제마다 환불은 하나뿐: uk_payments_original)
    Optional<Payment> findByOriginalPaymentId(Long originalPaymentId);

    // 목록에 "환불됨" 을 표시하려고 한 페이지의 결제 중 환불된 것을 한 번에 찾는다
    @Query("SELECT p.originalPaymentId FROM Payment p WHERE p.originalPaymentId IN :ids")
    List<Long> findRefundedIds(@Param("ids") Collection<Long> ids);

    // 관리자 화면 합계: 기간 안의 결제 또는 환불 합
    @Query("SELECT COALESCE(SUM(p.amount), 0) FROM Payment p WHERE p.kind = :kind AND p.createdAt >= :from AND p.createdAt < :to")
    long sumBetween(@Param("kind") Payment.Kind kind, @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    // 관리자 통계: 최근 N일간 일별 순매출 (결제 - 환불)
    @Query("""
            SELECT FUNCTION('DATE', p.createdAt),
                   SUM(CASE WHEN p.kind = com.company.cms.domain.billing.Payment.Kind.PAYMENT THEN p.amount ELSE 0 - p.amount END)
            FROM Payment p
            WHERE p.createdAt >= :from
            GROUP BY FUNCTION('DATE', p.createdAt)
            ORDER BY FUNCTION('DATE', p.createdAt)""")
    List<Object[]> sumDailyNetRevenue(@Param("from") LocalDateTime from);

    @Query("SELECT COUNT(p) FROM Payment p WHERE p.kind = :kind AND p.createdAt >= :from AND p.createdAt < :to")
    long countBetween(@Param("kind") Payment.Kind kind, @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);
}
