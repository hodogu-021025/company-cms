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
        List<InquiryAnswerResponse> answers,
        List<InquiryAttachmentResponse> attachments,
        boolean isOwner,
        boolean canDelete
) {

    private static final String HIDDEN = "비공개";

    // canViewContact: 직원/관리자이거나 본인이 등록한 문의가 아니면 이름/이메일/연락처는 가려서 내려준다.
    // isOwner: 본인이 등록한 문의일 때만 프론트에서 수정 버튼을 노출하기 위한 플래그.
    // canDelete: 삭제는 본인 또는 관리자가 가능하다(isOwner보다 넓음).
    public static InquiryDetailResponse from(Inquiry inquiry, boolean canViewContact, boolean isOwner, boolean canDelete) {
        User assignedUser = inquiry.getAssignedUser();
        return new InquiryDetailResponse(
                inquiry.getId(),
                canViewContact ? inquiry.getInquirerName() : HIDDEN,
                canViewContact ? inquiry.getEmail() : HIDDEN,
                canViewContact ? inquiry.getPhone() : HIDDEN,
                inquiry.getSubject(),
                inquiry.getMessage(),
                inquiry.getStatus(),
                assignedUser == null ? null : assignedUser.getId(),
                assignedUser == null ? null : assignedUser.getFullName(),
                inquiry.getCreatedAt(),
                inquiry.getAnswers().stream().map(InquiryAnswerResponse::from).toList(),
                inquiry.getAttachments().stream().map(InquiryAttachmentResponse::from).toList(),
                isOwner,
                canDelete
        );
    }
}
