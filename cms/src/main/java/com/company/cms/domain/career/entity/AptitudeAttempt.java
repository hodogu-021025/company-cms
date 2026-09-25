package com.company.cms.domain.career.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

// 적성검사 응시 한 번 (지원서 하나에 하나, 재응시 없음). 출제 문항 순서와 답은 쉼표 목록으로 둔다.
// 채점 결과(필수 맞힌 수·가산점)와 합격 여부를 함께 남겨 관리자 목록에서 바로 보여준다
@Entity
@Table(name = "aptitude_attempts")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AptitudeAttempt extends BaseTimeEntity {

    public static final String WRONG_REQUIRED = "WRONG_REQUIRED";
    public static final String TIME_OVER = "TIME_OVER";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "attempt_id")
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "application_id", nullable = false, unique = true)
    private CareerApplication application;

    @Column(name = "question_ids", length = 1000, nullable = false)
    private String questionIds;

    @Column(name = "answers", length = 2000)
    private String answers;

    @Column(name = "started_at", nullable = false)
    private LocalDateTime startedAt;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @Column(name = "submitted_at")
    private LocalDateTime submittedAt;

    @Column(name = "required_total", nullable = false)
    private int requiredTotal;

    @Column(name = "required_correct", nullable = false)
    private int requiredCorrect;

    @Column(name = "bonus_total", nullable = false)
    private int bonusTotal;

    @Column(name = "bonus_score", nullable = false)
    private int bonusScore;

    @Column(name = "passed")
    private Boolean passed;

    @Column(name = "fail_reason", length = 20)
    private String failReason;

    public AptitudeAttempt(CareerApplication application, List<Long> questionIds, LocalDateTime startedAt, LocalDateTime expiresAt) {
        this.application = application;
        this.questionIds = questionIds.stream().map(String::valueOf).collect(Collectors.joining(","));
        this.startedAt = startedAt;
        this.expiresAt = expiresAt;
    }

    public List<Long> questionIdList() {
        return Arrays.stream(questionIds.split(",")).map(Long::valueOf).toList();
    }

    public boolean isFinished() {
        return passed != null;
    }

    // 제출한 답 (문항 id → 고른 보기 번호). 답하지 않은 문항은 빠져 있다
    public Map<Long, Integer> answerMap() {
        if (answers == null || answers.isBlank()) return Map.of();
        return Arrays.stream(answers.split(","))
                .map(pair -> pair.split(":"))
                .collect(Collectors.toMap(p -> Long.valueOf(p[0]), p -> Integer.valueOf(p[1])));
    }

    // 채점 결과를 남긴다. 답은 "문항:보기" 쉼표 목록
    public void finish(Map<Long, Integer> answerMap, LocalDateTime submittedAt, int requiredTotal, int requiredCorrect,
                       int bonusTotal, int bonusScore, String failReason) {
        this.answers = answerMap.entrySet().stream().map(e -> e.getKey() + ":" + e.getValue()).collect(Collectors.joining(","));
        this.submittedAt = submittedAt;
        this.requiredTotal = requiredTotal;
        this.requiredCorrect = requiredCorrect;
        this.bonusTotal = bonusTotal;
        this.bonusScore = bonusScore;
        this.failReason = failReason;
        this.passed = failReason == null;
    }
}
