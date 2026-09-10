package com.company.cms.domain.chat.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.chat.dto.UnansweredQuestionRequest;
import com.company.cms.domain.chat.service.ChatQuestionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/chat")
@RequiredArgsConstructor
public class ChatController {

    private final ChatQuestionService chatQuestionService;

    // 프론트 챗봇이 규칙으로 답하지 못한 질문을 보고한다. 비회원도 챗봇을 쓰므로 로그인 없이 받는다.
    @PostMapping("/unanswered")
    public ResponseEntity<Void> reportUnanswered(
            @Valid @RequestBody UnansweredQuestionRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        chatQuestionService.recordUnanswered(request.question(), currentUser == null ? null : currentUser.userId());
        return ResponseEntity.noContent().build();
    }
}
