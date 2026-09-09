package com.company.cms.domain.user.dto;

import com.company.cms.domain.user.entity.SubscriptionPlan;
import jakarta.validation.constraints.NotNull;

public record SubscribeRequest(@NotNull(message = "플랜을 선택해주세요.") SubscriptionPlan plan) {
}
