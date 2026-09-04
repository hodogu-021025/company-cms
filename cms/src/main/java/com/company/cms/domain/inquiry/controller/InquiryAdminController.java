package com.company.cms.domain.inquiry.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.inquiry.dto.InquiryAssignRequest;
import com.company.cms.domain.inquiry.service.InquiryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/inquiries")
@RequiredArgsConstructor
public class InquiryAdminController {

    private final InquiryService inquiryService;

    @PostMapping("/{id}/assign")
    public ResponseEntity<Void> assign(
            @PathVariable Long id,
            @Valid @RequestBody InquiryAssignRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        inquiryService.assignInquiry(id, request.employeeId(), currentUser.isAdmin());
        return ResponseEntity.noContent().build();
    }
}
