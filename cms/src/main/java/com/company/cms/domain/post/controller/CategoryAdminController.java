package com.company.cms.domain.post.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.post.dto.CategoryCreateRequest;
import com.company.cms.domain.post.dto.CategoryResponse;
import com.company.cms.domain.post.service.CategoryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/categories")
@RequiredArgsConstructor
public class CategoryAdminController {

    private final CategoryService categoryService;
    private final com.company.cms.domain.audit.AdminAuditService audit;

    @GetMapping
    public ResponseEntity<List<CategoryResponse>> listAll(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        List<CategoryResponse> categories = categoryService.listAllCategories(currentUser.isAdmin()).stream()
                .map(CategoryResponse::from)
                .toList();
        return ResponseEntity.ok(categories);
    }

    @PostMapping
    public ResponseEntity<Map<String, Long>> create(
            @Valid @RequestBody CategoryCreateRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        Long categoryId = categoryService.createCategory(
                request.name(), request.slug(), request.accessLevel(), request.sortOrder(), currentUser.isAdmin());
        audit.record(currentUser, "게시판 추가", request.name(), request.slug());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("categoryId", categoryId));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Void> update(
            @PathVariable Long id,
            @Valid @RequestBody CategoryCreateRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        categoryService.updateCategory(
                id, request.name(), request.slug(), request.accessLevel(), request.sortOrder(), currentUser.isAdmin());
        audit.record(currentUser, "게시판 수정", request.name(), request.slug() + " · " + request.accessLevel());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/activate")
    public ResponseEntity<Void> activate(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        categoryService.activate(id, currentUser.isAdmin());
        audit.record(currentUser, "게시판 활성화", categoryService.nameOf(id), null);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/deactivate")
    public ResponseEntity<Void> deactivate(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        categoryService.deactivate(id, currentUser.isAdmin());
        audit.record(currentUser, "게시판 비활성화", categoryService.nameOf(id), null);
        return ResponseEntity.noContent().build();
    }
}
