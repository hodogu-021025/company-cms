package com.company.cms.domain.inquiry.dto;

import com.company.cms.domain.inquiry.entity.Inquiry;
import com.company.cms.domain.inquiry.entity.InquiryStatus;
import com.company.cms.domain.user.entity.User;

import java.time.LocalDateTime;
import java.util.List;

public record InquiryDetailResponse(
        Long id,
        String inquirerName,
        String email,
        String phone,
        String subject,
        String message,
        InquiryStatus status,
        Long assignedUserId,
        String assignedUserName,
        LocalDateTime createdAt,
        List<InquiryAnswerResponse> answers
) {

    public static InquiryDetailResponse from(Inquiry inquiry) {
        User assignedUser = inquiry.getAssignedUser();
        return new InquiryDetailResponse(
                inquiry.getId(),
                inquiry.getInquirerName(),
                inquiry.getEmail(),
                inquiry.getPhone(),
                inquiry.getSubject(),
                inquiry.getMessage(),
                inquiry.getStatus(),
                assignedUser == null ? null : assignedUser.getId(),
                assignedUser == null ? null : assignedUser.getFullName(),
                inquiry.getCreatedAt(),
                inquiry.getAnswers().stream().map(InquiryAnswerResponse::from).toList()
        );
    }
}
