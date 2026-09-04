package com.company.cms.domain.user.dto;

import jakarta.validation.constraints.NotBlank;

public record RoleAssignRequest(@NotBlank(message = "권한을 지정해주세요.") String roleName) {
}
