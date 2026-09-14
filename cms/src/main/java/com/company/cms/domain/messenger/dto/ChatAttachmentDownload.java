package com.company.cms.domain.messenger.dto;

import org.springframework.core.io.Resource;

public record ChatAttachmentDownload(Resource resource, String filename, String contentType) {
}
