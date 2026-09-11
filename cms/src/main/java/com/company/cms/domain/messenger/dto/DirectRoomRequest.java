package com.company.cms.domain.messenger.dto;

import jakarta.validation.constraints.NotNull;

public record DirectRoomRequest(@NotNull(message = "대화 상대를 골라주세요.") Long userId) {
}
