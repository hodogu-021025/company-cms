package com.company.cms.domain.career.controller;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.career.dto.CareerPendingSummary;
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
import org.springframework.security.core.annotation.AuthenticationPrincipal;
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

// 채용 관리(지원서). 관리자는 모든 직군, 팀장은 자기 부서가 맡은 직군의 지원서만 (범위는 CareerApplicationService.scopeFor)
@RestController
@RequestMapping("/api/intranet/careers/applications")
@RequiredArgsConstructor
public class CareerApplicationAdminController {

    private final CareerApplicationService service;
    private final AptitudeTestService testService;

    // 한 페이지씩 (page 는 0부터, 기본 10건, 최대 50건)
    @GetMapping
    public ResponseEntity<PageResponse<CareerApplicationResponse>> list(@RequestParam(required = false) ApplicationStatus status,
                                                                         @RequestParam(defaultValue = "0") int page,
                                                                         @RequestParam(defaultValue = "10") int size,
                                                                         @AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok(service.list(service.scopeFor(user), status, page, Math.min(Math.max(size, 1), 50)));
    }

    // 알림 카드용: 검토 대기 건수와 가장 최근 한 건 (목록 전체를 받지 않는다)
    @GetMapping("/pending")
    public ResponseEntity<CareerPendingSummary> pending(@AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok(service.pendingSummary(service.scopeFor(user)));
    }

    // 적성검사 답안 (문항별 지원자의 답과 정답)
    @GetMapping("/{id}/test")
    public ResponseEntity<AptitudeReviewResponse> testReview(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser user) {
        service.assertInScope(service.scopeFor(user), id);
        return ResponseEntity.ok(testService.review(id));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<CareerApplicationResponse> changeStatus(@PathVariable Long id, @Valid @RequestBody ApplicationStatusRequest request, @AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok(service.changeStatus(service.scopeFor(user), id, request.status(), Boolean.TRUE.equals(request.sendMail())));
    }

    @GetMapping("/{id}/download")
    public ResponseEntity<Resource> download(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser user) {
        InquiryAttachmentDownload download = service.download(service.scopeFor(user), id);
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
    public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser user) {
        service.delete(service.scopeFor(user), id);
        return ResponseEntity.noContent().build();
    }
}
