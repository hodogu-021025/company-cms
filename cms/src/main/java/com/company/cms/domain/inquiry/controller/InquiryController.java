package com.company.cms.domain.inquiry.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.inquiry.dto.InquiryAnswerRequest;
import com.company.cms.domain.inquiry.dto.InquiryCreateRequest;
import com.company.cms.domain.inquiry.dto.InquiryDetailResponse;
import com.company.cms.domain.inquiry.dto.InquirySummary;
import com.company.cms.domain.inquiry.entity.InquiryStatus;
import com.company.cms.domain.inquiry.service.InquiryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inquiries")
@RequiredArgsConstructor
public class InquiryController {

    private final InquiryService inquiryService;

    @PostMapping
    public ResponseEntity<Map<String, Long>> create(@Valid @RequestBody InquiryCreateRequest request) {
        Long inquiryId = inquiryService.createInquiry(
                request.inquirerName(), request.email(), request.phone(), request.subject(), request.message());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("inquiryId", inquiryId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<InquiryDetailResponse> get(@PathVariable Long id) {
        return ResponseEntity.ok(InquiryDetailResponse.from(inquiryService.getInquiry(id)));
    }

    @GetMapping
    public ResponseEntity<List<InquirySummary>> list(@RequestParam(required = false) InquiryStatus status) {
        List<InquirySummary> summaries = inquiryService.listInquiries(status).stream()
                .map(InquirySummary::from)
                .toList();
        return ResponseEntity.ok(summaries);
    }

    @GetMapping("/my")
    public ResponseEntity<List<InquirySummary>> myAssigned(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        List<InquirySummary> summaries = inquiryService.listMyAssignedInquiries(currentUser.userId()).stream()
                .map(InquirySummary::from)
                .toList();
        return ResponseEntity.ok(summaries);
    }

    @PostMapping("/{id}/answers")
    public ResponseEntity<Void> answer(
            @PathVariable Long id,
            @Valid @RequestBody InquiryAnswerRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        inquiryService.answerInquiry(id, currentUser.userId(), request.answerContent());
        return ResponseEntity.noContent().build();
    }
}
