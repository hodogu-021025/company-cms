package com.company.cms.domain.chat.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.chat.dto.ChatFaqRuleResponse;
import com.company.cms.domain.chat.dto.UnansweredQuestionRequest;
import com.company.cms.domain.chat.service.ChatFaqRuleService;
import com.company.cms.domain.chat.service.ChatQuestionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/chat")
@RequiredArgsConstructor
public class ChatController {

    private final ChatQuestionService chatQuestionService;
    private final ChatFaqRuleService chatFaqRuleService;

    // 챗봇 위젯이 시작할 때 읽는 관리자 등록 답변 규칙(활성만). 비회원도 챗봇을 쓰므로 공개.
    @GetMapping("/rules")
    public ResponseEntity<List<ChatFaqRuleResponse>> rules() {
        return ResponseEntity.ok(chatFaqRuleService.activeRules());
    }

    // 프론트 챗봇이 규칙으로 답하지 못한 질문을 보고한다. 비회원도 챗봇을 쓰므로 로그인 없이 받는다.
    @PostMapping("/unanswered")
    public ResponseEntity<Void> reportUnanswered(
            @Valid @RequestBody UnansweredQuestionRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            jakarta.servlet.http.HttpServletRequest http) {
        chatQuestionService.recordUnanswered(request.question(), currentUser == null ? null : currentUser.userId(), http.getRemoteAddr());
        return ResponseEntity.noContent().build();
    }
}
