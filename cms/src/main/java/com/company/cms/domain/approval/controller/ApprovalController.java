package com.company.cms.domain.approval.controller;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.approval.dto.ApprovalDetail;
import com.company.cms.domain.approval.dto.ApprovalInput;
import com.company.cms.domain.approval.dto.ApprovalSummary;
import com.company.cms.domain.approval.service.ApprovalAttachmentService;
import com.company.cms.domain.approval.service.ApprovalService;
import com.company.cms.domain.post.dto.AttachmentDownload;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

// 전자결재 (/api/intranet/** 은 직원·팀장·관리자만)
@RestController
@RequestMapping("/api/intranet/approvals")
@RequiredArgsConstructor
public class ApprovalController {

    private final ApprovalService approvalService;
    private final ApprovalAttachmentService attachmentService;

    // 승인 의견·반려 사유
    public record DecisionRequest(@Size(max = 500, message = "의견은 500자 이하여야 합니다.") String comment) {
    }

    // box: PENDING 결재 대기 / DRAFTED 기안함 / CC 참조함 / DONE 완료함
    @GetMapping
    public ResponseEntity<PageResponse<ApprovalSummary>> box(
            @RequestParam(defaultValue = "PENDING") ApprovalService.Box box, @RequestParam(defaultValue = "0") int page,
            @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(approvalService.box(me, box, page));
    }

    @GetMapping("/pending-count")
    public ResponseEntity<Map<String, Long>> pendingCount(@AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(Map.of("count", approvalService.pendingCount(me)));
    }

    // 참조자 후보 (작성 화면). 조직도에는 부서 없는 직원이 빠져 있어 따로 준다
    @GetMapping("/cc-candidates")
    public ResponseEntity<List<com.company.cms.domain.approval.dto.ApprovalCcCandidate>> ccCandidates(
            @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(approvalService.ccCandidates(me));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApprovalDetail> detail(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(approvalService.detail(id, me));
    }

    @PostMapping
    public ResponseEntity<ApprovalDetail> create(@Valid @RequestBody ApprovalInput input, @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.status(HttpStatus.CREATED).body(approvalService.create(me, input));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApprovalDetail> update(@PathVariable Long id, @Valid @RequestBody ApprovalInput input,
                                                 @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(approvalService.update(id, me, input));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser me) {
        approvalService.delete(id, me);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/submit")
    public ResponseEntity<ApprovalDetail> submit(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(approvalService.submit(id, me));
    }

    @PostMapping("/{id}/withdraw")
    public ResponseEntity<ApprovalDetail> withdraw(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(approvalService.withdraw(id, me));
    }

    @PostMapping("/{id}/approve")
    public ResponseEntity<ApprovalDetail> approve(@PathVariable Long id, @Valid @RequestBody(required = false) DecisionRequest request,
                                                  @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(approvalService.approve(id, me, request == null ? null : request.comment()));
    }

    @PostMapping("/{id}/reject")
    public ResponseEntity<ApprovalDetail> reject(@PathVariable Long id, @Valid @RequestBody DecisionRequest request,
                                                 @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(approvalService.reject(id, me, request.comment()));
    }

    // 이 문서 내용으로 새 임시저장 문서 (반려된 문서 다시 기안)
    @PostMapping("/{id}/copy")
    public ResponseEntity<ApprovalDetail> copy(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.status(HttpStatus.CREATED).body(approvalService.copy(id, me));
    }

    // ── 첨부 ──

    @PostMapping("/{id}/attachments")
    public ResponseEntity<Map<String, Long>> upload(@PathVariable Long id, @RequestPart("file") MultipartFile file,
                                                    @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("id", attachmentService.upload(id, me, file)));
    }

    @GetMapping("/attachments/{attachmentId}/download")
    public ResponseEntity<Resource> download(@PathVariable Long attachmentId, @AuthenticationPrincipal AuthenticatedUser me) {
        AttachmentDownload download = attachmentService.download(attachmentId, me);
        String encodedFilename = URLEncoder.encode(download.filename(), StandardCharsets.UTF_8).replace("+", "%20");
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(download.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename*=UTF-8''" + encodedFilename)
                .body(download.resource());
    }

    @DeleteMapping("/attachments/{attachmentId}")
    public ResponseEntity<Void> deleteAttachment(@PathVariable Long attachmentId, @AuthenticationPrincipal AuthenticatedUser me) {
        attachmentService.delete(attachmentId, me);
        return ResponseEntity.noContent().build();
    }
}
