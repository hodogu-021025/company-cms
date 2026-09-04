package com.company.cms.domain.post.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.post.service.PostService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/posts")
@RequiredArgsConstructor
public class PostAdminController {

    private final PostService postService;

    @PostMapping("/{id}/pin")
    public ResponseEntity<Void> pin(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        postService.pin(id, currentUser.isAdmin());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/unpin")
    public ResponseEntity<Void> unpin(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        postService.unpin(id, currentUser.isAdmin());
        return ResponseEntity.noContent().build();
    }
}
