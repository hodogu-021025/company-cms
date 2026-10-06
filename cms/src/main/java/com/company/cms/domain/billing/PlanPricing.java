package com.company.cms.domain.billing;

import com.company.cms.domain.user.entity.BillingCycle;
import com.company.cms.domain.user.entity.SubscriptionPlan;

// 플랜 가격. 금액은 서버가 정한다 (화면이 보낸 금액은 믿지 않는다).
// 프론트 data/plans.ts 의 price·YEARLY_DISCOUNT·monthlyPriceFor 와 같은 값이어야 한다
public final class PlanPricing {

    public static final double YEARLY_DISCOUNT = 0.15;

    private PlanPricing() {
    }

    public static int monthlyListPrice(SubscriptionPlan plan) {
        return switch (plan) {
            case FREE -> 0;
            case LITE -> 9_900;
            case PRO -> 29_900;
            case SUPER -> 149_000;
        };
    }

    // 결제 주기별 월 요금: 연간은 15% 할인 뒤 100원 단위로 반올림
    public static int monthlyPrice(SubscriptionPlan plan, BillingCycle cycle) {
        int list = monthlyListPrice(plan);
        if (cycle == BillingCycle.MONTHLY || list == 0) return list;
        return (int) (Math.round(list * (1 - YEARLY_DISCOUNT) / 100.0) * 100);
    }

    // 한 번에 결제하는 금액: 월간은 한 달치, 연간은 월 요금 × 12
    public static int chargeAmount(SubscriptionPlan plan, BillingCycle cycle) {
        return monthlyPrice(plan, cycle) * periodMonths(cycle);
    }

    public static int periodMonths(BillingCycle cycle) {
        return cycle == BillingCycle.YEARLY ? 12 : 1;
    }
}
