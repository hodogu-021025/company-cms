package com.company.cms.domain.user.dto;

public record UserProfile(String fullName, String email, String phoneNumber, boolean subscribed) {
}
