package com.company.cms.domain.inquiry.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.inquiry.dto.InquiryAttachmentDownload;
import com.company.cms.domain.inquiry.service.InquiryService;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/inquiry-attachments")
@RequiredArgsConstructor
public class InquiryAttachmentController {

    private final InquiryService inquiryService;

    @GetMapping("/{id}/download")
    public ResponseEntity<Resource> download(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        InquiryAttachmentDownload download = inquiryService.downloadAttachment(
                id, currentUser.userId(), currentUser.isEmployee());

        String encodedFilename = URLEncoder.encode(download.filename(), StandardCharsets.UTF_8).replace("+", "%20");
        MediaType contentType = download.contentType() == null
                ? MediaType.APPLICATION_OCTET_STREAM
                : MediaType.parseMediaType(download.contentType());

        return ResponseEntity.ok()
                .contentType(contentType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename*=UTF-8''" + encodedFilename)
                .body(download.resource());
    }
}
