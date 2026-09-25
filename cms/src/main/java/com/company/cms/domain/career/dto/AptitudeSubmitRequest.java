package com.company.cms.domain.career.dto;

import jakarta.validation.constraints.NotNull;

import java.util.Map;

// 답안: 문항 id → 고른 보기 번호(0부터). 고르지 않은 문항은 빠져 있어도 된다 (오답으로 채점)
public record AptitudeSubmitRequest(@NotNull(message = "답안이 비어 있습니다.") Map<Long, Integer> answers) {
}
