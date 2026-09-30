package com.company.cms.domain.post.dto;

import com.company.cms.domain.post.entity.PostAttachment;

public record AttachmentResponse(Long id, String originalFilename, String downloadUrl, Long fileSize, String contentType) {

    public static AttachmentResponse from(PostAttachment attachment) {
        return new AttachmentResponse(
                attachment.getId(),
                attachment.getOriginalFilename(),
                "/api/attachments/" + attachment.getId() + "/download",
                attachment.getFileSize(),
                com.company.cms.common.storage.AttachmentPolicy.contentTypeOf(attachment.getOriginalFilename()));
    }
}
