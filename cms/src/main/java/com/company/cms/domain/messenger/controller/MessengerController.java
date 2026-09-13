package com.company.cms.domain.messenger.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.messenger.dto.ChatMessageResponse;
import com.company.cms.domain.messenger.dto.ChatRoomSummary;
import com.company.cms.domain.messenger.dto.ChatUserResponse;
import com.company.cms.domain.messenger.dto.DirectRoomRequest;
import com.company.cms.domain.messenger.dto.SendMessageRequest;
import com.company.cms.domain.messenger.dto.UnreadCounts;
import com.company.cms.domain.messenger.service.MessengerService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

// 사내 채팅. /api/intranet/** 은 SecurityConfig 에서 직원·관리자만 통과한다.
@RestController
@RequestMapping("/api/intranet/chat")
@RequiredArgsConstructor
public class MessengerController {

    private final MessengerService messengerService;

    @GetMapping("/rooms")
    public ResponseEntity<List<ChatRoomSummary>> rooms(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(messengerService.listRooms(currentUser.userId()));
    }

    @PostMapping("/rooms/direct")
    public ResponseEntity<ChatRoomSummary> openDirect(
            @Valid @RequestBody DirectRoomRequest request, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(messengerService.openDirectRoom(currentUser.userId(), request.userId()));
    }

    @GetMapping("/users")
    public ResponseEntity<List<ChatUserResponse>> users(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(messengerService.listChatUsers(currentUser.userId()));
    }

    // after 가 없으면 최근 메시지, 있으면 그 id 뒤에 온 메시지만 (폴링)
    @GetMapping("/rooms/{roomId}/messages")
    public ResponseEntity<List<ChatMessageResponse>> messages(
            @PathVariable Long roomId,
            @RequestParam(required = false) Long after,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(messengerService.listMessages(roomId, currentUser.userId(), after));
    }

    @PostMapping("/rooms/{roomId}/messages")
    public ResponseEntity<ChatMessageResponse> send(
            @PathVariable Long roomId,
            @Valid @RequestBody SendMessageRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED).body(messengerService.send(roomId, currentUser.userId(), currentUser.isAdmin(), request.content()));
    }

    // unread = 전체, messages = 일반 메시지, notices = 공지 알림 (버튼의 두 배지)
    @GetMapping("/unread")
    public ResponseEntity<Map<String, Long>> unread(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        UnreadCounts counts = messengerService.unreadCounts(currentUser.userId());
        return ResponseEntity.ok(Map.of("unread", counts.total(), "messages", counts.messages(), "notices", counts.notices()));
    }
}
