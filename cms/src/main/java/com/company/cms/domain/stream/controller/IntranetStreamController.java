package com.company.cms.domain.stream.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.stream.dto.StreamTicketResponse;
import com.company.cms.domain.stream.service.IntranetStreamRegistry;
import com.company.cms.domain.stream.service.StreamTicketService;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

// 인트라넷 실시간 신호 스트림 (docs/sse-migration.md). /api/intranet/** 은 SecurityConfig 에서 직원·관리자만 통과한다.
//  1) POST /ticket : 로그인한 요청(Authorization 헤더)으로 1회용 티켓을 받는다
//  2) GET  ?ticket= : EventSource 로 연결한다. 인증은 StreamTicketFilter 가 티켓으로 세운다
@RestController
@RequestMapping("/api/intranet/stream")
@RequiredArgsConstructor
public class IntranetStreamController {

    private final StreamTicketService ticketService;
    private final IntranetStreamRegistry streamRegistry;

    @PostMapping("/ticket")
    public ResponseEntity<StreamTicketResponse> ticket(@AuthenticationPrincipal AuthenticatedUser me) {
        StreamTicketService.Issued issued = ticketService.issue(me);
        return ResponseEntity.ok(new StreamTicketResponse(issued.ticket(), issued.expiresInSeconds()));
    }

    // 프록시가 신호를 모아 두지 않도록 캐시·버퍼링을 끈다 (nginx 는 X-Accel-Buffering 을 따른다)
    @GetMapping(produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(@AuthenticationPrincipal AuthenticatedUser me, HttpServletResponse response) {
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-cache");
        response.setHeader("X-Accel-Buffering", "no");
        return streamRegistry.connect(me.userId());
    }
}
