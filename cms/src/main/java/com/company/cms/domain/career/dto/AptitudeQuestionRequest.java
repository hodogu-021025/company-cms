package com.company.cms.domain.career.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

// 적성검사 문항 등록·수정. postingGroup 이 null 이면 모든 직군 공통 (관리자만 만들 수 있다).
// postingId 가 null 이면 그 직군 공통, 값이 있으면 그 공고(careers/postings.json) 지원자에게만 출제
public record AptitudeQuestionRequest(
        @Pattern(regexp = "[a-z]{1,20}", message = "직군이 올바르지 않습니다.") String postingGroup,
        @Pattern(regexp = "[a-z0-9-]{1,80}", message = "공고가 올바르지 않습니다.") String postingId,
        @NotNull(message = "필수 문항인지 골라주세요.") Boolean required,
        @NotBlank(message = "문항을 입력해주세요.") @Size(max = 1000, message = "문항은 1000자까지 적을 수 있습니다.") String question,
        @NotNull(message = "보기를 입력해주세요.") @Size(min = 2, max = 8, message = "보기는 2개에서 8개까지 넣을 수 있습니다.") List<@NotBlank(message = "빈 보기가 있습니다.") @Size(max = 300, message = "보기 하나는 300자까지 적을 수 있습니다.") String> choices,
        @NotNull(message = "정답을 골라주세요.") @Min(value = 0, message = "정답이 올바르지 않습니다.") Integer answerIndex,
        @Min(value = 0, message = "가산점은 0 이상이어야 합니다.") @Max(value = 100, message = "가산점은 100까지입니다.") Integer points,
        Boolean active,
        @Min(value = 0, message = "순서는 0 이상이어야 합니다.") Integer sortOrder
) {
}
