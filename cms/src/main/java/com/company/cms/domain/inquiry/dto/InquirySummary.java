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

    // canViewContact: 직원/관리자가 아니면 문의자 이름은 가려서 내려준다.
    public static InquirySummary from(Inquiry inquiry, boolean canViewContact) {
        User assignedUser = inquiry.getAssignedUser();
        return new InquirySummary(
                inquiry.getId(),
                canViewContact ? inquiry.getInquirerName() : "비공개",
                inquiry.getSubject(),
                inquiry.getStatus(),
                assignedUser == null ? null : assignedUser.getId(),
                assignedUser == null ? null : assignedUser.getFullName(),
                inquiry.getCreatedAt()
        );
    }
}
