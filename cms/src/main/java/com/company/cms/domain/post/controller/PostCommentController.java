package com.company.cms.domain.post.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.post.dto.PostCommentRequest;
import com.company.cms.domain.post.dto.PostCommentResponse;
import com.company.cms.domain.post.service.PostCommentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Set;

// 공지·게시글 댓글. 읽기(GET)는 /api/posts/** 규칙을 따르되 서비스가 글을 볼 수 있는지 확인하고, 쓰기·고치기·지우기는 로그인이 필요하다
@RestController
@RequestMapping("/api/posts/{postId}/comments")
@RequiredArgsConstructor
public class PostCommentController {

    private final PostCommentService commentService;

    @GetMapping
    public ResponseEntity<List<PostCommentResponse>> list(@PathVariable Long postId, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(commentService.list(postId, rolesOf(currentUser), currentUser == null ? null : currentUser.userId()));
    }

    @PostMapping
    public ResponseEntity<PostCommentResponse> create(@PathVariable Long postId, @Valid @RequestBody PostCommentRequest request,
                                                      @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(commentService.create(postId, currentUser.userId(), currentUser.roles(), request.content(), request.parentId()));
    }

    @PatchMapping("/{commentId}")
    public ResponseEntity<PostCommentResponse> update(@PathVariable Long postId, @PathVariable Long commentId,
                                                      @Valid @RequestBody PostCommentRequest request,
                                                      @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(commentService.update(postId, commentId, currentUser.userId(), currentUser.roles(), request.content()));
    }

    @DeleteMapping("/{commentId}")
    public ResponseEntity<Void> delete(@PathVariable Long postId, @PathVariable Long commentId,
                                       @AuthenticationPrincipal AuthenticatedUser currentUser) {
        commentService.delete(postId, commentId, currentUser.userId(), currentUser.roles());
        return ResponseEntity.noContent().build();
    }

    private static Set<String> rolesOf(AuthenticatedUser currentUser) {
        return currentUser == null ? Set.of() : currentUser.roles();
    }
}
