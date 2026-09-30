package com.company.cms.domain.user.dto;

import com.company.cms.domain.user.entity.UserStatus;

import java.time.LocalDateTime;

// roles: 지금 DB 의 권한. 필터는 토큰에 적힌 권한 대신 이것을 써서, 권한을 빼면 토큰 만료(30분)를 기다리지 않고 바로 막힌다
public record UserSecurityState(UserStatus status, LocalDateTime passwordChangedAt, java.util.Set<String> roles) {
}
