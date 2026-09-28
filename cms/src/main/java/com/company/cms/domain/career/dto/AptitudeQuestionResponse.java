package com.company.cms.domain.career.dto;

import com.company.cms.domain.career.entity.AptitudeQuestion;

import java.time.LocalDateTime;
import java.util.List;

// 검사 관리 화면의 문항 한 줄 (정답 포함. 지원자용 AptitudeTestView 와 달리 관리자·팀장만 본다)
public record AptitudeQuestionResponse(
        Long id,
        String postingGroup,
        // 공고 id 와 제목. null 이면 직군 공통
        String postingId,
        String postingTitle,
        boolean required,
        String question,
        List<String> choices,
        int answerIndex,
        int points,
        boolean active,
        int sortOrder,
        LocalDateTime updatedAt
) {
    public static AptitudeQuestionResponse from(AptitudeQuestion q, String postingTitle) {
        return new AptitudeQuestionResponse(q.getId(), q.getPostingGroup(), q.getPostingId(), postingTitle, q.isRequired(), q.getQuestion(), q.choiceList(),
                q.getAnswerIndex(), q.getPoints(), q.isActive(), q.getSortOrder(), q.getUpdatedAt());
    }
}
