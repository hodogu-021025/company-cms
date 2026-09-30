package com.company.cms.domain.messenger.dto;

import com.company.cms.domain.messenger.entity.ChatMessage;

// 메시지에 붙은 파일. 다운로드는 참여자만 할 수 있는 API 경로로만 받는다.
public record ChatAttachmentResponse(String filename, long size, String contentType, String downloadUrl) {

    public static ChatAttachmentResponse from(ChatMessage message) {
        if (!message.hasAttachment()) return null;
        return new ChatAttachmentResponse(
                message.getAttachmentFilename(),
                message.getAttachmentSize(),
                // 저장된 값(예전에 브라우저가 보낸 것)이 아니라 확장자로 정한다. 화면은 이 값으로 사진 미리보기를 정한다
                com.company.cms.common.storage.AttachmentPolicy.contentTypeOf(message.getAttachmentFilename()),
                "/api/intranet/chat/attachments/" + message.getId() + "/download");
    }
}
