package com.company.cms.domain.inquiry.dto;

import org.springframework.core.io.Resource;

public record InquiryAttachmentDownload(Resource resource, String filename, String contentType) {
}
