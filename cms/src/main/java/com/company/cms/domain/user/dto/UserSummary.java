package com.company.cms.domain.user.dto;

import com.company.cms.domain.user.entity.User;

import java.util.List;

public record UserSummary(
        Long id,
        String username,
        String fullName,
        String email,
        String phoneNumber,
        String department,
        String status,
        List<String> roles
) {

    public static UserSummary from(User user) {
        return new UserSummary(
                user.getId(),
                user.getUsername(),
                user.getFullName(),
                user.getEmail(),
                user.getPhoneNumber(),
                user.getDepartment(),
                user.getStatus().name(),
                user.getUserRoles().stream().map(ur -> ur.getRole().getRoleName()).toList()
        );
    }
}
