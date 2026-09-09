package com.company.cms.domain.user.entity;

public enum SubscriptionPlan {
    FREE, LITE, PRO, SUPER;

    public boolean isPaid() {
        return this != FREE;
    }
}
