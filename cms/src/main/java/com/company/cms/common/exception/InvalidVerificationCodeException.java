package com.company.cms.common.exception;

// 인증코드가 틀렸을 때. IllegalArgumentException 이라 400 으로 내려가지만, 틀린 횟수는 저장돼야 하므로
// EmailVerificationService.verify 가 이 예외에 한해 트랜잭션을 되돌리지 않는다
public class InvalidVerificationCodeException extends IllegalArgumentException {
    public InvalidVerificationCodeException(String message) {
        super(message);
    }
}
