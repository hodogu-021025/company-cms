package com.company.cms.domain.chat.controller;

import com.company.cms.domain.chat.dto.ChatFaqRuleRequest;
import com.company.cms.domain.chat.dto.ChatFaqRuleResponse;
import com.company.cms.domain.chat.service.ChatFaqRuleService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

// 관리자가 화면에서 챗봇 답변 규칙을 관리한다. /api/admin/** 은 SecurityConfig 에서 ROLE_ADMIN 만 통과한다.
@RestController
@RequestMapping("/api/admin/chat/rules")
@RequiredArgsConstructor
public class ChatFaqRuleAdminController {

    private final ChatFaqRuleService service;

    // 10개씩 (공용 페이지 모양)
    @GetMapping
    public ResponseEntity<com.company.cms.common.dto.PageResponse<ChatFaqRuleResponse>> list(
            @org.springframework.web.bind.annotation.RequestParam(defaultValue = "0") int page,
            @org.springframework.web.bind.annotation.RequestParam(defaultValue = "10") int size) {
        return ResponseEntity.ok(service.allRules(page, size));
    }

    @PostMapping
    public ResponseEntity<ChatFaqRuleResponse> create(@Valid @RequestBody ChatFaqRuleRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ChatFaqRuleResponse> update(@PathVariable Long id, @Valid @RequestBody ChatFaqRuleRequest request) {
        return ResponseEntity.ok(service.update(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
