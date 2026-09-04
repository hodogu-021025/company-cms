package com.company.cms.domain.user.dto;

import com.company.cms.domain.user.entity.UserStatus;

import java.time.LocalDateTime;

public record UserSecurityState(UserStatus status, LocalDateTime passwordChangedAt) {
}
