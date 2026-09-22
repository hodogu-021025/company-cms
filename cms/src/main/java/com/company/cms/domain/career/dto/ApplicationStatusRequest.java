package com.company.cms.domain.career.dto;

import com.company.cms.domain.career.entity.ApplicationStatus;
import jakarta.validation.constraints.NotNull;

public record ApplicationStatusRequest(@NotNull(message = "상태를 골라주세요.") ApplicationStatus status) {
}
