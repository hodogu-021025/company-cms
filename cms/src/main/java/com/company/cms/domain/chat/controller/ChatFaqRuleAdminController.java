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
    private final com.company.cms.domain.audit.AdminAuditService audit;

    // 기록에 남길 규칙 이름: 키워드 앞부분
    private static String ruleLabel(ChatFaqRuleResponse rule) {
        return "#" + rule.id() + " " + String.join(", ", rule.keywords());
    }

    // 10개씩 (공용 페이지 모양)
    @GetMapping
    public ResponseEntity<com.company.cms.common.dto.PageResponse<ChatFaqRuleResponse>> list(
            @org.springframework.web.bind.annotation.RequestParam(defaultValue = "0") int page,
            @org.springframework.web.bind.annotation.RequestParam(defaultValue = "10") int size) {
        return ResponseEntity.ok(service.allRules(page, size));
    }

    @PostMapping
    public ResponseEntity<ChatFaqRuleResponse> create(@Valid @RequestBody ChatFaqRuleRequest request,
                                                      @org.springframework.security.core.annotation.AuthenticationPrincipal com.company.cms.common.security.AuthenticatedUser me) {
        ChatFaqRuleResponse created = service.create(request);
        audit.record(me, "챗봇 답변 추가", ruleLabel(created), null);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    public ResponseEntity<ChatFaqRuleResponse> update(@PathVariable Long id, @Valid @RequestBody ChatFaqRuleRequest request,
                                                      @org.springframework.security.core.annotation.AuthenticationPrincipal com.company.cms.common.security.AuthenticatedUser me) {
        ChatFaqRuleResponse updated = service.update(id, request);
        audit.record(me, "챗봇 답변 수정", ruleLabel(updated), updated.active() ? null : "사용 안 함");
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id,
                                       @org.springframework.security.core.annotation.AuthenticationPrincipal com.company.cms.common.security.AuthenticatedUser me) {
        service.delete(id);
        audit.record(me, "챗봇 답변 삭제", "#" + id, null);
        return ResponseEntity.noContent().build();
    }
}
