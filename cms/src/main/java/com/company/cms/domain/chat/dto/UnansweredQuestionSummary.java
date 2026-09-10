package com.company.cms.domain.chat.dto;

import java.time.LocalDateTime;

// 같은 질문(정규화 기준)을 묶은 한 줄: 대표 원문, 들어온 횟수, 마지막으로 물어본 시각.
public record UnansweredQuestionSummary(
        String normalizedQuestion,
        String sampleQuestion,
        long count,
        LocalDateTime lastAskedAt
) {
}
