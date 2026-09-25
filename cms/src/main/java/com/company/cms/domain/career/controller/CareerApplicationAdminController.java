package com.company.cms.domain.career.controller;

import com.company.cms.domain.career.dto.ApplicationStatusRequest;
import com.company.cms.domain.career.dto.AptitudeReviewResponse;
import com.company.cms.domain.career.dto.CareerApplicationResponse;
import com.company.cms.domain.career.entity.ApplicationStatus;
import com.company.cms.domain.career.service.AptitudeTestService;
import com.company.cms.domain.career.service.CareerApplicationService;
import com.company.cms.domain.inquiry.dto.InquiryAttachmentDownload;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;

// 관리자용 지원서 관리. /api/admin/** 은 SecurityConfig 가 관리자만 통과시킨다
@RestController
@RequestMapping("/api/admin/careers/applications")
@RequiredArgsConstructor
public class CareerApplicationAdminController {

    private final CareerApplicationService service;
    private final AptitudeTestService testService;

    @GetMapping
    public ResponseEntity<List<CareerApplicationResponse>> list(@RequestParam(required = false) ApplicationStatus status) {
        return ResponseEntity.ok(service.list(status));
    }

    // 적성검사 답안 (문항별 지원자의 답과 정답)
    @GetMapping("/{id}/test")
    public ResponseEntity<AptitudeReviewResponse> testReview(@PathVariable Long id) {
        return ResponseEntity.ok(testService.review(id));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<CareerApplicationResponse> changeStatus(@PathVariable Long id, @Valid @RequestBody ApplicationStatusRequest request) {
        return ResponseEntity.ok(service.changeStatus(id, request.status(), Boolean.TRUE.equals(request.sendMail())));
    }

    @GetMapping("/{id}/download")
    public ResponseEntity<Resource> download(@PathVariable Long id) {
        InquiryAttachmentDownload download = service.download(id);
        String encodedFilename = URLEncoder.encode(download.filename(), StandardCharsets.UTF_8).replace("+", "%20");
        MediaType contentType = download.contentType() == null
                ? MediaType.APPLICATION_OCTET_STREAM
                : MediaType.parseMediaType(download.contentType());
        return ResponseEntity.ok()
                .contentType(contentType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename*=UTF-8''" + encodedFilename)
                .body(download.resource());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
