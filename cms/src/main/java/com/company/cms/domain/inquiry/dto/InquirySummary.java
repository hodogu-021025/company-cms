package com.company.cms.domain.inquiry.dto;

import com.company.cms.domain.inquiry.entity.Inquiry;
import com.company.cms.domain.inquiry.entity.InquiryStatus;
import com.company.cms.domain.user.entity.User;

import java.time.LocalDateTime;

public record InquirySummary(
        Long id,
        String inquirerName,
        String subject,
        InquiryStatus status,
        Long assignedUserId,
        String assignedUserName,
        LocalDateTime createdAt
) {

    public static InquirySummary from(Inquiry inquiry) {
        User assignedUser = inquiry.getAssignedUser();
        return new InquirySummary(
                inquiry.getId(),
                inquiry.getInquirerName(),
                inquiry.getSubject(),
                inquiry.getStatus(),
                assignedUser == null ? null : assignedUser.getId(),
                assignedUser == null ? null : assignedUser.getFullName(),
                inquiry.getCreatedAt()
        );
    }
}
