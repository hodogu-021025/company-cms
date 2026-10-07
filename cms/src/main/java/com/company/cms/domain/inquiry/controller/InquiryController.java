package com.company.cms.domain.inquiry.controller;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.inquiry.dto.InquiryAnswerRequest;
import com.company.cms.domain.inquiry.dto.InquiryCreateRequest;
import com.company.cms.domain.inquiry.dto.InquiryDetailResponse;
import com.company.cms.domain.inquiry.dto.InquirySummary;
import com.company.cms.domain.inquiry.dto.InquiryUpdateRequest;
import com.company.cms.domain.inquiry.entity.InquiryStatus;
import com.company.cms.domain.inquiry.service.InquiryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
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

import org.springframework.security.access.AccessDeniedException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inquiries")
@RequiredArgsConstructor
public class InquiryController {

    private final InquiryService inquiryService;

    @PostMapping
    public ResponseEntity<Map<String, Long>> create(
            @Valid @RequestPart("request") InquiryCreateRequest request,
            @RequestPart(value = "files", required = false) List<MultipartFile> files,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        Long inquiryId = inquiryService.createInquiry(
                request.inquirerName(), request.email(), request.phone(), request.subject(), request.message(),
                files, currentUser.userId());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("inquiryId", inquiryId));
    }

    // 문의 상세는 작성자 본인과 직원·관리자만 본다 (본문에 고객이 적은 내용이 공개되지 않게).
    // 문의자의 이름/이메일/연락처는 관리자이거나 본인일 때만 보여준다(직원에게는 "비공개"로 가림).
    // 직원은 문의를 읽고 답변할 수 있지만 개인정보는 보지 못한다.
    @GetMapping("/{id}")
    public ResponseEntity<InquiryDetailResponse> get(
            @PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        var inquiry = inquiryService.getInquiry(id);
        boolean isOwner = inquiry.isSubmittedBy(currentUser == null ? null : currentUser.userId());
        if (!isOwner && (currentUser == null || !currentUser.isEmployee())) {
            throw new AccessDeniedException("본인이 등록한 문의만 볼 수 있습니다.");
        }
        boolean isAdmin = currentUser != null && currentUser.isAdmin();
        // 작성자 본인은 처리 완료된 문의를 수정·삭제할 수 없다(관리자는 완료 여부와 상관없이 삭제 가능).
        boolean canDelete = isAdmin || (isOwner && inquiry.getStatus() == InquiryStatus.PENDING);
        return ResponseEntity.ok(
                InquiryDetailResponse.from(inquiry, canViewContact(currentUser, isOwner), isOwner, canDelete));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Void> update(
            @PathVariable Long id,
            @Valid @RequestBody InquiryUpdateRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        inquiryService.updateInquiry(
                id, currentUser.userId(), request.inquirerName(), request.email(), request.phone(),
                request.subject(), request.message());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        inquiryService.deleteInquiry(id, currentUser.userId(), currentUser.isAdmin());
        return ResponseEntity.noContent().build();
    }

    // 전체 문의 목록은 직원·관리자만 (고객은 /mine 으로 자기 문의만 본다).
    // 문의가 쌓여도 한 번에 다 내려주지 않도록 page(0부터)/size 로 잘라 준다. 기본 10건.
    @GetMapping
    public ResponseEntity<PageResponse<InquirySummary>> list(
            @RequestParam(required = false) InquiryStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "" + InquiryService.DEFAULT_PAGE_SIZE) int size,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        if (currentUser == null || !currentUser.isEmployee()) {
            throw new AccessDeniedException("문의 목록은 직원만 볼 수 있습니다.");
        }
        Long currentUserId = currentUser == null ? null : currentUser.userId();
        PageResponse<InquirySummary> response = PageResponse.from(
                inquiryService.listInquiries(status, page, size),
                inquiry -> InquirySummary.from(inquiry, canViewContact(currentUser, inquiry.isSubmittedBy(currentUserId))));
        return ResponseEntity.ok(response);
    }

    private boolean canViewContact(AuthenticatedUser currentUser, boolean isOwner) {
        return currentUser != null && (currentUser.isAdmin() || isOwner);
    }

    @GetMapping("/my")
    public ResponseEntity<List<InquirySummary>> myAssigned(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        // 문의자 이름은 다른 목록과 같은 기준으로 가린다 (답변한 직원이라도 관리자나 문의한 본인이 아니면 "비공개")
        List<InquirySummary> summaries = inquiryService.listMyAssignedInquiries(currentUser.userId()).stream()
                .map(inquiry -> InquirySummary.from(inquiry, canViewContact(currentUser, inquiry.isSubmittedBy(currentUser.userId()))))
                .toList();
        return ResponseEntity.ok(summaries);
    }

    @GetMapping("/mine")
    public ResponseEntity<List<InquirySummary>> mine(
            @RequestParam(required = false) InquiryStatus status,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        List<InquirySummary> summaries = inquiryService.listMyInquiries(currentUser.userId(), status).stream()
                .map(inquiry -> InquirySummary.from(inquiry, true))
                .toList();
        return ResponseEntity.ok(summaries);
    }

    @PostMapping("/{id}/answers")
    public ResponseEntity<Void> answer(
            @PathVariable Long id,
            @Valid @RequestBody InquiryAnswerRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        inquiryService.answerInquiry(id, currentUser.userId(), currentUser.isEmployee(), request.answerContent());
        return ResponseEntity.noContent().build();
    }
}
