package com.company.cms.domain.inquiry.dto;

import com.company.cms.domain.inquiry.entity.InquiryAttachment;

public record InquiryAttachmentResponse(Long id, String originalFilename, String downloadUrl, Long fileSize, String contentType) {

    public static InquiryAttachmentResponse from(InquiryAttachment attachment) {
        return new InquiryAttachmentResponse(
                attachment.getId(),
                attachment.getOriginalFilename(),
                "/api/inquiry-attachments/" + attachment.getId() + "/download",
                attachment.getFileSize(),
                com.company.cms.common.storage.AttachmentPolicy.contentTypeOf(attachment.getOriginalFilename()));
    }
}
