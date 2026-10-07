package com.company.cms.domain.billing;

import com.company.cms.domain.user.entity.BillingCycle;
import com.company.cms.domain.user.entity.SubscriptionPlan;
import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;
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

    // 요금표 계약 파일(프론트 data/planPrices.json)과 같은지: 한쪽만 가격을 바꾸면 요금제 화면과 실제 청구액이 달라진다
    @Test
    void 가격은_프론트와_함께_쓰는_요금표_계약과_같다() throws Exception {
        Path contract = Path.of("..", "frontend", "src", "data", "planPrices.json");
        tools.jackson.databind.JsonNode json = new tools.jackson.databind.ObjectMapper().readTree(Files.readString(contract));
        assertEquals(json.get("yearlyDiscount").asDouble(), PlanPricing.YEARLY_DISCOUNT);
        for (SubscriptionPlan plan : SubscriptionPlan.values()) {
            assertEquals(json.get("monthly").get(plan.name()).asInt(), PlanPricing.monthlyPrice(plan, BillingCycle.MONTHLY), plan + " 월간");
            assertEquals(json.get("yearlyMonthly").get(plan.name()).asInt(), PlanPricing.monthlyPrice(plan, BillingCycle.YEARLY), plan + " 연간(월)");
        }
    }

    // 갱신한 기간의 끝은 처음 결제한 날을 기준으로 한다 (31일 결제가 2/28 → 3/28 로 밀린 채 굳지 않게)
    @Test
    void 다음_결제일은_처음_결제한_날을_기준으로_정한다() {
        LocalDateTime anchor = LocalDateTime.of(2027, 1, 31, 10, 0);
        LocalDateTime feb = BillingService.nextPeriodEnd(anchor, anchor, 1);
        assertEquals(LocalDateTime.of(2027, 2, 28, 10, 0), feb);
        assertEquals(LocalDateTime.of(2027, 3, 31, 10, 0), BillingService.nextPeriodEnd(anchor, feb, 1));
        assertEquals(LocalDateTime.of(2027, 4, 30, 10, 0), BillingService.nextPeriodEnd(anchor, LocalDateTime.of(2027, 3, 31, 10, 0), 1));
        // 연간
        assertEquals(LocalDateTime.of(2029, 1, 31, 10, 0), BillingService.nextPeriodEnd(anchor, LocalDateTime.of(2028, 1, 31, 10, 0), 12));
        // 시작일을 모르면(예전 구독) 한 주기를 더한다
        assertEquals(LocalDateTime.of(2027, 3, 28, 10, 0), BillingService.nextPeriodEnd(null, LocalDateTime.of(2027, 2, 28, 10, 0), 1));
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
