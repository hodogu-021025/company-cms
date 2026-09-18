package com.company.cms.domain.post.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.post.dto.CategoryResponse;
import com.company.cms.domain.post.service.CategoryAccessPolicy;
import com.company.cms.domain.post.service.CategoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/categories")
@RequiredArgsConstructor
public class CategoryController {

    private final CategoryService categoryService;

    @GetMapping
    public ResponseEntity<List<CategoryResponse>> list(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        Set<String> roles = currentUser == null ? Set.of() : currentUser.roles();
        // 캐시된 전체 목록에서 이 사람이 볼 수 있는 것만 고른다
        List<CategoryResponse> categories = categoryService.activeCategoryList().stream()
                .filter(category -> CategoryAccessPolicy.isReadable(category.accessLevel(), roles))
                .toList();
        return ResponseEntity.ok(categories);
    }
}
