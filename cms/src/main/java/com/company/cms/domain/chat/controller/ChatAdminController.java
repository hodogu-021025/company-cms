package com.company.cms.domain.chat.controller;

import com.company.cms.domain.chat.dto.UnansweredQuestionSummary;
import com.company.cms.domain.chat.service.ChatQuestionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

// /api/admin/** 은 SecurityConfig 에서 ROLE_ADMIN 만 통과한다.
@RestController
@RequestMapping("/api/admin/chat/unanswered")
@RequiredArgsConstructor
public class ChatAdminController {

    private final ChatQuestionService chatQuestionService;
    private final com.company.cms.domain.audit.AdminAuditService audit;

    // 10개씩 (공용 페이지 모양)
    @GetMapping
    public ResponseEntity<com.company.cms.common.dto.PageResponse<UnansweredQuestionSummary>> list(
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
        return ResponseEntity.ok(chatQuestionService.summarize(page, size));
    }

    // 규칙을 추가해 처리한 질문 묶음을 지운다.
    @DeleteMapping
    public ResponseEntity<Map<String, Integer>> deleteGroup(@RequestParam("question") String normalizedQuestion,
                                                            @org.springframework.security.core.annotation.AuthenticationPrincipal com.company.cms.common.security.AuthenticatedUser me) {
        int deleted = chatQuestionService.deleteGroup(normalizedQuestion);
        audit.record(me, "챗봇 미응답 질문 삭제", normalizedQuestion, deleted + "건");
        return ResponseEntity.ok(Map.of("deleted", deleted));
    }
}
