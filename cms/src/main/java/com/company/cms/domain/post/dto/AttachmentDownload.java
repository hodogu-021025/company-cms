package com.company.cms.domain.post.dto;

import org.springframework.core.io.Resource;

public record AttachmentDownload(Resource resource, String filename, String contentType) {
}
