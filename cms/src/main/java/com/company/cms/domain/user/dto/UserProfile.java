package com.company.cms.domain.user.dto;

import com.company.cms.domain.user.entity.BillingCycle;
import com.company.cms.domain.user.entity.SubscriptionPlan;

public record UserProfile(
        String fullName, String email, String phoneNumber, SubscriptionPlan plan, BillingCycle billingCycle,
        // 구독을 시작하거나 바꾼 시각 (미구독이면 null)
        java.time.LocalDateTime subscribedAt,
        // 이번 이용 기간 끝 = 다음 결제(자동 갱신) 예정 시각 (미구독이면 null)
        java.time.LocalDateTime subscriptionEndsAt) {

    public boolean subscribed() {
        return plan.isPaid();
    }
}
