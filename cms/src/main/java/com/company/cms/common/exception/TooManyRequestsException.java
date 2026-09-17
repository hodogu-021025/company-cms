package com.company.cms.common.exception;

// 짧은 시간에 너무 많이 요청했을 때 (인증 메일 재발송 간격, IP 당 발송 횟수). 429 로 내려간다
public class TooManyRequestsException extends RuntimeException {
    public TooManyRequestsException(String message) {
        super(message);
    }
}
