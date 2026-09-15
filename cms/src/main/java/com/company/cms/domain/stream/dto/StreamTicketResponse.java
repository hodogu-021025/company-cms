package com.company.cms.domain.stream.dto;

// SSE 연결 티켓. GET /api/intranet/stream?ticket=... 에 한 번만 쓸 수 있다
public record StreamTicketResponse(String ticket, long expiresInSeconds) {
}
