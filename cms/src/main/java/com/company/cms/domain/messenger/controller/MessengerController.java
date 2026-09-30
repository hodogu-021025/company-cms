package com.company.cms.domain.messenger.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.messenger.dto.ChatAttachmentDownload;
import com.company.cms.domain.messenger.dto.ChatMessageResponse;
import com.company.cms.domain.messenger.dto.ChatRoomSummary;
import com.company.cms.domain.messenger.dto.ChatUserResponse;
import com.company.cms.domain.messenger.dto.DirectRoomRequest;
import com.company.cms.domain.messenger.dto.MessageWindow;
import com.company.cms.domain.messenger.dto.SendMessageRequest;
import com.company.cms.domain.messenger.service.MessengerService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.multipart.MultipartFile;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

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

    // 대화방 상단 고정 / 해제
    @PostMapping("/rooms/{roomId}/pin")
    public ResponseEntity<Void> pin(@PathVariable Long roomId, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        messengerService.setPinned(roomId, currentUser.userId(), true);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/rooms/{roomId}/pin")
    public ResponseEntity<Void> unpin(@PathVariable Long roomId, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        messengerService.setPinned(roomId, currentUser.userId(), false);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/users")
    public ResponseEntity<List<ChatUserResponse>> users(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(messengerService.listChatUsers(currentUser.userId()));
    }

    // after 가 없으면 최근 메시지, 있으면 그 id 뒤에 온 메시지만 (폴링)
    // 폴링 최적화: 응답에 창의 ETag 를 싣고, 클라이언트가 If-None-Match 로 되돌려 준 값과 같으면 본문 없이 304.
    // 읽은 위치 갱신은 listMessages 안에서 이미 끝나므로 304 여도 "여기까지 읽었다"는 유지된다.
    // 방 안 검색: 본문에 q 가 들어간 메시지 (최신 순, 최대 50건)
    @GetMapping("/rooms/{roomId}/messages/search")
    public ResponseEntity<List<ChatMessageResponse>> search(
            @PathVariable Long roomId, @RequestParam String q, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(messengerService.search(roomId, currentUser.userId(), q));
    }

    @GetMapping("/rooms/{roomId}/messages")
    public ResponseEntity<List<ChatMessageResponse>> messages(
            @PathVariable Long roomId,
            @RequestParam(required = false) Long after,
            // before 가 있으면 그 앞의 오래된 메시지 한 페이지 (이전 대화 더 보기). 읽은 위치·ETag 와 무관하다
            @RequestParam(required = false) Long before,
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            WebRequest request) {
        if (before != null) {
            return ResponseEntity.ok(messengerService.listOlderMessages(roomId, currentUser.userId(), before));
        }
        MessageWindow window = messengerService.listMessages(roomId, currentUser.userId(), after);
        if (request.checkNotModified(window.etag())) {
            return null; // Spring 이 304 + ETag 헤더로 응답을 끝낸다
        }
        return ResponseEntity.ok().eTag(window.etag()).body(window.messages());
    }

    // 내가 보낸 메시지 수정 (본문은 보낼 때와 같은 규칙: 비어 있지 않고 2000자 이내)
    @PatchMapping("/messages/{messageId}")
    public ResponseEntity<ChatMessageResponse> edit(
            @PathVariable Long messageId,
            @Valid @RequestBody SendMessageRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(messengerService.editMessage(messageId, currentUser.userId(), request.content()));
    }

    // 메시지 삭제(소프트): 본인 것은 누구나, 관리자는 모든 메시지. 바뀐 메시지를 돌려줘 화면이 바로 "삭제된 메시지입니다" 로 바뀌게 한다
    @DeleteMapping("/messages/{messageId}")
    public ResponseEntity<ChatMessageResponse> delete(@PathVariable Long messageId, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(messengerService.deleteMessage(messageId, currentUser.userId(), currentUser.isAdmin()));
    }

    @PostMapping("/rooms/{roomId}/messages")
    public ResponseEntity<ChatMessageResponse> send(
            @PathVariable Long roomId,
            @Valid @RequestBody SendMessageRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED).body(messengerService.send(roomId, currentUser.userId(), canAnnounce(currentUser), request.content(), request.replyToId()));
    }

    // 파일 보내기(multipart). content 는 파일과 함께 적는 글로, 없어도 된다. replyToId 가 있으면 답장으로 보낸다
    @PostMapping(value = "/rooms/{roomId}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ChatMessageResponse> sendAttachment(
            @PathVariable Long roomId,
            @RequestPart("file") MultipartFile file,
            @RequestParam(value = "content", required = false) String content,
            @RequestParam(value = "replyToId", required = false) Long replyToId,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(messengerService.sendAttachment(roomId, currentUser.userId(), canAnnounce(currentUser), file, content, replyToId));
    }

    @GetMapping("/attachments/{messageId}/download")
    public ResponseEntity<Resource> downloadAttachment(@PathVariable Long messageId, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        ChatAttachmentDownload download = messengerService.downloadAttachment(messageId, currentUser.userId());
        String encodedFilename = URLEncoder.encode(download.filename(), StandardCharsets.UTF_8).replace("+", "%20");
        MediaType contentType = download.contentType() == null
                ? MediaType.APPLICATION_OCTET_STREAM
                : MediaType.parseMediaType(download.contentType());
        return ResponseEntity.ok()
                .contentType(contentType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename*=UTF-8''" + encodedFilename)
                .body(download.resource());
    }

    // 안 읽은 메시지 수 (채팅 버튼 배지). unread 와 messages 는 같은 값 (예전에는 공지 알림을 따로 셌다)
    @GetMapping("/unread")
    public ResponseEntity<Map<String, Long>> unread(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        long count = messengerService.unreadCount(currentUser.userId());
        return ResponseEntity.ok(Map.of("unread", count, "messages", count));
    }

    // 전체(공지) 방에 글을 쓸 수 있는 사람: 관리자와 팀장
    private static boolean canAnnounce(AuthenticatedUser user) {
        return user.isAdmin() || user.isManager();
    }
}
