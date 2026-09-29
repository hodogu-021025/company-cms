package com.company.cms.domain.career.controller;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.career.dto.CareerPostingRequest;
import com.company.cms.domain.career.dto.CareerPostingResponse;
import com.company.cms.domain.career.service.CareerApplicationService;
import com.company.cms.domain.career.service.CareerPostingService;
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
import org.springframework.web.bind.annotation.RestController;

// 공고 관리 (만들기·고치기·지우기). 팀장은 자기 부서 직군의 공고만, 관리자는 전부
@RestController
@RequestMapping("/api/intranet/careers/postings")
@RequiredArgsConstructor
public class CareerPostingAdminController {

    private final CareerApplicationService applicationService;
    private final CareerPostingService postingService;

    // 한 페이지씩 (page 는 0부터, 기본 10개, 최대 50개)
    @GetMapping
    public ResponseEntity<PageResponse<CareerPostingResponse>> list(@RequestParam(required = false) String group,
                                                                     @RequestParam(defaultValue = "0") int page,
                                                                     @RequestParam(defaultValue = "10") int size,
                                                                     @AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok(postingService.list(applicationService.scopeFor(user), group, page, Math.min(Math.max(size, 1), 50)));
    }

    @PostMapping
    public ResponseEntity<CareerPostingResponse> create(@Valid @RequestBody CareerPostingRequest request, @AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(postingService.create(applicationService.scopeFor(user), request));
    }

    @PutMapping("/{group}/{id}")
    public ResponseEntity<CareerPostingResponse> update(@PathVariable String group, @PathVariable String id,
                                                        @Valid @RequestBody CareerPostingRequest request, @AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok(postingService.update(applicationService.scopeFor(user), group, id, request));
    }

    @DeleteMapping("/{group}/{id}")
    public ResponseEntity<Void> delete(@PathVariable String group, @PathVariable String id, @AuthenticationPrincipal AuthenticatedUser user) {
        postingService.delete(applicationService.scopeFor(user), group, id);
        return ResponseEntity.noContent().build();
    }
}
