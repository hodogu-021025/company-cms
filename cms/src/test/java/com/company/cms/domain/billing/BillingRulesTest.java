package com.company.cms.domain.billing;

import com.company.cms.domain.user.entity.BillingCycle;
import com.company.cms.domain.user.entity.SubscriptionPlan;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;

// 금액 계산 규칙 (DB 없이)
class BillingRulesTest {

    @Test
    void 가격은_프론트_요금표와_같고_연간은_15퍼센트_할인_뒤_100원_단위로_반올림한다() {
        assertEquals(9_900, PlanPricing.chargeAmount(SubscriptionPlan.LITE, BillingCycle.MONTHLY));
        assertEquals(8_400 * 12, PlanPricing.chargeAmount(SubscriptionPlan.LITE, BillingCycle.YEARLY));
        assertEquals(25_400 * 12, PlanPricing.chargeAmount(SubscriptionPlan.PRO, BillingCycle.YEARLY));
        assertEquals(126_700 * 12, PlanPricing.chargeAmount(SubscriptionPlan.SUPER, BillingCycle.YEARLY));
        assertEquals(0, PlanPricing.chargeAmount(SubscriptionPlan.FREE, BillingCycle.YEARLY));
    }

    @Test
    void 환불은_남은_기간만큼_일할_계산하고_10원_미만은_버린다() {
        LocalDateTime start = LocalDateTime.of(2026, 10, 1, 0, 0);
        Payment p = Payment.charge("STAR-T", 1L, "n", "e", Payment.Reason.NEW, SubscriptionPlan.LITE, BillingCycle.MONTHLY,
                9_900, Payment.Method.CARD, "VISA", "4242", "00000000", start, start.plusDays(30), start);

        assertEquals(9_900, BillingService.refundAmount(p, start));
        assertEquals(9_900, BillingService.refundAmount(p, start.minusDays(1)));
        assertEquals(4_950, BillingService.refundAmount(p, start.plusDays(15)));
        // 9,900 × 20/30 = 6,600 / 9,900 × 1/30 = 330 / 9,900 × 1/3 일 = 110
        assertEquals(6_600, BillingService.refundAmount(p, start.plusDays(10)));
        assertEquals(330, BillingService.refundAmount(p, start.plusDays(29)));
        // 9,900 × 7/30 = 2,310 / 9,900 × 7.5/30 = 2,475 → 2,470
        assertEquals(2_470, BillingService.refundAmount(p, start.plusDays(22).plusHours(12)));
        assertEquals(0, BillingService.refundAmount(p, start.plusDays(30)));
        assertEquals(0, BillingService.refundAmount(p, start.plusDays(40)));
    }
}
