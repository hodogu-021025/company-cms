package com.company.cms.domain.career.controller;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.career.dto.AptitudeQuestionRequest;
import com.company.cms.domain.career.dto.AptitudeQuestionResponse;
import com.company.cms.domain.career.dto.CareerScopeResponse;
import com.company.cms.domain.career.service.AptitudeQuestionService;
import com.company.cms.domain.career.service.CareerApplicationService;
import com.company.cms.domain.career.service.CareerScope;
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

import java.util.List;

// 검사 관리(적성검사 문항 CRUD)와 채용 관리 범위. 팀장은 자기 부서 직군만, 관리자는 전부 (범위는 CareerApplicationService.scopeFor)
@RestController
@RequestMapping("/api/intranet/careers")
@RequiredArgsConstructor
public class AptitudeQuestionAdminController {

    private final CareerApplicationService applicationService;
    private final AptitudeQuestionService questionService;

    // 로그인한 사람이 다룰 수 있는 직군 (화면이 탭·선택지를 그릴 때 쓴다)
    @GetMapping("/scope")
    public ResponseEntity<CareerScopeResponse> scope(@AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok(CareerScopeResponse.from(applicationService.scopeFor(user)));
    }

    // 한 페이지씩 (page 는 0부터, 기본 10개, 최대 50개)
    @GetMapping("/questions")
    public ResponseEntity<PageResponse<AptitudeQuestionResponse>> list(@RequestParam(required = false) String group, @RequestParam(required = false) String posting,
                                                                        @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size,
                                                                        @AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok(questionService.list(applicationService.scopeFor(user), group, posting, page, Math.min(Math.max(size, 1), 50)));
    }

    @PostMapping("/questions")
    public ResponseEntity<AptitudeQuestionResponse> create(@Valid @RequestBody AptitudeQuestionRequest request, @AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(questionService.create(applicationService.scopeFor(user), request));
    }

    @PutMapping("/questions/{id}")
    public ResponseEntity<AptitudeQuestionResponse> update(@PathVariable Long id, @Valid @RequestBody AptitudeQuestionRequest request, @AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok(questionService.update(applicationService.scopeFor(user), id, request));
    }

    @DeleteMapping("/questions/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser user) {
        questionService.delete(applicationService.scopeFor(user), id);
        return ResponseEntity.noContent().build();
    }
}
