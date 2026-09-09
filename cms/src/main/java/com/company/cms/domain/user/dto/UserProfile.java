package com.company.cms.domain.user.dto;

import com.company.cms.domain.user.entity.BillingCycle;
import com.company.cms.domain.user.entity.SubscriptionPlan;

public record UserProfile(
        String fullName, String email, String phoneNumber, SubscriptionPlan plan, BillingCycle billingCycle) {

    public boolean subscribed() {
        return plan.isPaid();
    }
}
