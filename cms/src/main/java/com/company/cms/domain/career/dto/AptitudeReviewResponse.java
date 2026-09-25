package com.company.cms.domain.career.dto;

import com.company.cms.domain.career.entity.AptitudeAttempt;
import com.company.cms.domain.career.entity.AptitudeQuestion;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

// 관리자가 보는 적성검사 답안: 문항마다 지원자가 고른 보기와 정답. 지원자 화면(AptitudeTestView)에는 정답이 실리지 않는다
public record AptitudeReviewResponse(
        LocalDateTime startedAt,
        LocalDateTime submittedAt,
        long seconds,
        boolean passed,
        String failReason,
        int requiredCorrect,
        int requiredTotal,
        int bonusScore,
        int bonusTotal,
        List<Item> items
) {
    // answerIndex 가 null 이면 답하지 않은 문항
    public record Item(Long id, String question, List<String> choices, boolean required, int points,
                       Integer answerIndex, int correctIndex, boolean correct) {
    }

    public static AptitudeReviewResponse from(AptitudeAttempt attempt, List<AptitudeQuestion> questions) {
        Map<Long, Integer> answers = attempt.answerMap();
        List<Item> items = questions.stream()
                .map(q -> new Item(q.getId(), q.getQuestion(), q.choiceList(), q.isRequired(), q.getPoints(),
                        answers.get(q.getId()), q.getAnswerIndex(), q.isCorrect(answers.get(q.getId()))))
                .toList();
        return new AptitudeReviewResponse(attempt.getStartedAt(), attempt.getSubmittedAt(),
                Duration.between(attempt.getStartedAt(), attempt.getSubmittedAt()).toSeconds(),
                Boolean.TRUE.equals(attempt.getPassed()), attempt.getFailReason(),
                attempt.getRequiredCorrect(), attempt.getRequiredTotal(), attempt.getBonusScore(), attempt.getBonusTotal(), items);
    }
}
