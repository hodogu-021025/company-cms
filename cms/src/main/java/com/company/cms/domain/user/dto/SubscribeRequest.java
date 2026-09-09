package com.company.cms.domain.user.dto;

import com.company.cms.domain.user.entity.BillingCycle;
import com.company.cms.domain.user.entity.SubscriptionPlan;
import jakarta.validation.constraints.NotNull;

public record SubscribeRequest(
        @NotNull(message = "플랜을 선택해주세요.") SubscriptionPlan plan,
        BillingCycle billingCycle) {

    // 결제 주기를 안 보내면 월간으로 본다.
    public BillingCycle billingCycleOrDefault() {
        return billingCycle == null ? BillingCycle.MONTHLY : billingCycle;
    }
}
