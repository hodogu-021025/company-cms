package com.company.cms.domain.billing;

import com.company.cms.domain.user.entity.BillingCycle;
import com.company.cms.domain.user.entity.SubscriptionPlan;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

// 모의 결제 거래 한 건 (V56): 결제(PAYMENT) 또는 환불(REFUND). 금액은 늘 양수로 적고 kind 로 구분한다.
// 카드는 카드사와 끝 4자리만 남긴다 (카드 번호 전체·유효기간·CVC 는 저장하지 않는다)
@Entity
@Table(name = "payments")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Payment {

    public enum Kind { PAYMENT, REFUND }

    // NEW 신규 구독, CHANGE 플랜·주기 변경, RENEWAL 자동 갱신, CANCEL 해지, ADMIN 관리자 환불
    public enum Reason { NEW, CHANGE, RENEWAL, CANCEL, ADMIN }

    // 결제 수단 (V58). 카드는 카드사·끝 4자리를 함께 남기고, 간편결제는 수단만 남긴다
    public enum Method { CARD, KAKAOPAY, TOSSPAY }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "payment_id")
    private Long id;

    @Column(name = "order_id", length = 40, nullable = false, unique = true)
    private String orderId;

    // 계정을 지우면 DB 가 NULL 로 바꾼다 (기록은 남는다)
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "buyer_name", length = 50, nullable = false)
    private String buyerName;

    @Column(name = "buyer_email", length = 100, nullable = false)
    private String buyerEmail;

    @Enumerated(EnumType.STRING)
    @Column(name = "kind", length = 10, nullable = false)
    private Kind kind;

    @Enumerated(EnumType.STRING)
    @Column(name = "reason", length = 20, nullable = false)
    private Reason reason;

    @Enumerated(EnumType.STRING)
    @Column(name = "plan", length = 20, nullable = false)
    private SubscriptionPlan plan;

    @Enumerated(EnumType.STRING)
    @Column(name = "billing_cycle", length = 20, nullable = false)
    private BillingCycle billingCycle;

    @Column(name = "amount", nullable = false)
    private int amount;

    @Enumerated(EnumType.STRING)
    @Column(name = "method", length = 20, nullable = false)
    private Method method;

    // 결제 기능 이전부터 구독 중이던 계정의 자동 갱신은 카드 정보가 없다 (null)
    @Column(name = "card_brand", length = 20)
    private String cardBrand;

    @Column(name = "card_last4", length = 4)
    private String cardLast4;

    @Column(name = "approval_no", length = 20, nullable = false)
    private String approvalNo;

    // 결제가 덮는 이용 기간 [periodStart, periodEnd). 환불이면 null
    @Column(name = "period_start")
    private LocalDateTime periodStart;

    @Column(name = "period_end")
    private LocalDateTime periodEnd;

    // 환불이면 환불한 결제 (결제 하나에 환불은 한 번만: uk_payments_original)
    @Column(name = "original_payment_id")
    private Long originalPaymentId;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    static Payment charge(String orderId, Long userId, String buyerName, String buyerEmail, Reason reason,
                          SubscriptionPlan plan, BillingCycle cycle, int amount, Method method, String cardBrand, String cardLast4,
                          String approvalNo, LocalDateTime periodStart, LocalDateTime periodEnd, LocalDateTime at) {
        Payment p = new Payment();
        p.orderId = orderId;
        p.userId = userId;
        p.buyerName = buyerName;
        p.buyerEmail = buyerEmail;
        p.kind = Kind.PAYMENT;
        p.reason = reason;
        p.plan = plan;
        p.billingCycle = cycle;
        p.amount = amount;
        p.method = method;
        p.cardBrand = cardBrand;
        p.cardLast4 = cardLast4;
        p.approvalNo = approvalNo;
        p.periodStart = periodStart;
        p.periodEnd = periodEnd;
        p.createdAt = at;
        return p;
    }

    // 결제를 같은 수단(카드·간편결제)으로 되돌린다
    static Payment refund(String orderId, Payment original, Reason reason, int amount, String approvalNo, LocalDateTime at) {
        Payment p = new Payment();
        p.orderId = orderId;
        p.userId = original.userId;
        p.buyerName = original.buyerName;
        p.buyerEmail = original.buyerEmail;
        p.kind = Kind.REFUND;
        p.reason = reason;
        p.plan = original.plan;
        p.billingCycle = original.billingCycle;
        p.amount = amount;
        p.method = original.method;
        p.cardBrand = original.cardBrand;
        p.cardLast4 = original.cardLast4;
        p.approvalNo = approvalNo;
        p.originalPaymentId = original.id;
        p.createdAt = at;
        return p;
    }
}
