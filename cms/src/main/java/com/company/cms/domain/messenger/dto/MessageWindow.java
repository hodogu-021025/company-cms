package com.company.cms.domain.messenger.dto;

import java.util.List;

// 방의 메시지 창과 그 상태를 요약한 ETag. 폴링 클라이언트가 ETag 를 If-None-Match 로 되돌려 주면
// 컨트롤러가 같은지 비교해 본문 없이 304 로 답한다 (대화가 없는 동안 3초마다 같은 JSON 을 다시 보내지 않는다).
public record MessageWindow(List<ChatMessageResponse> messages, String etag) {
}
