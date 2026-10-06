package com.company.cms.domain.audit;

import com.company.cms.common.dto.PageResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

// 관리 기록 조회 (/api/admin/** 은 관리자만). 최신이 먼저, 10건씩
@RestController
@RequestMapping("/api/admin/audit-logs")
@RequiredArgsConstructor
public class AdminAuditController {

    private final AdminAuditService service;

    @GetMapping
    public ResponseEntity<PageResponse<AdminAuditService.AdminAuditLogResponse>> list(@RequestParam(defaultValue = "0") int page) {
        return ResponseEntity.ok(service.list(page));
    }
}
