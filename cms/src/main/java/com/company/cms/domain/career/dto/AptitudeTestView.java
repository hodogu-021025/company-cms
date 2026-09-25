package com.company.cms.domain.career.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// 지원자에게 보여주는 적성검사 화면 상태. 정답은 절대 담지 않는다.
//  NOT_STARTED: 안내(문항 수·제한 시간·기한)만,  IN_PROGRESS: 문항과 남은 시간(expiresAt, 서버 시각 now),
//  PASSED / FAILED: 결과만 (점수는 지원자에게 보여주지 않는다)
public record AptitudeTestView(
        String state,
        String postingTitle,
        LocalDate deadline,
        int timeLimitMinutes,
        int requiredCount,
        int optionalCount,
        List<Question> questions,
        LocalDateTime expiresAt,
        LocalDateTime now,
        String failReason
) {
    public record Question(Long id, String question, List<String> choices, boolean required, int points) {
    }
}
