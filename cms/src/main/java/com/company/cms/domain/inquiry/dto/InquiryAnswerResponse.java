package com.company.cms.domain.inquiry.dto;

import com.company.cms.domain.inquiry.entity.InquiryAnswer;

import java.time.LocalDateTime;

public record InquiryAnswerResponse(Long id, Long authorId, String authorName, String answerContent, LocalDateTime answeredAt) {

    public static InquiryAnswerResponse from(InquiryAnswer answer) {
        return new InquiryAnswerResponse(
                answer.getId(),
                answer.getAuthor().getId(),
                answer.getAuthor().getFullName(),
                answer.getAnswerContent(),
                answer.getAnsweredAt());
    }
}
