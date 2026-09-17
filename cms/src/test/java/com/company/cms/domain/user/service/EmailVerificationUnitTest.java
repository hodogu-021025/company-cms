package com.company.cms.domain.user.service;

import com.company.cms.domain.user.entity.EmailVerification;
import com.company.cms.domain.user.entity.VerificationPurpose;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

// 시간이 걸리는 부분(만료, 토큰 수명, IP 한도)은 컨테이너 없이 시각을 넣어 본다
class EmailVerificationUnitTest {

    @Test
    void 인증코드는_10분이_지나면_만료되고_다시_보내면_틀린_횟수와_인증_결과가_초기화된다() {
        LocalDateTime sent = LocalDateTime.of(2026, 9, 17, 10, 0);
        EmailVerification v = new EmailVerification("a@example.com", VerificationPurpose.SIGNUP, "hash1", sent, Duration.ofMinutes(10));
        assertFalse(v.isExpired(sent.plusMinutes(9).plusSeconds(59)));
        assertTrue(v.isExpired(sent.plusMinutes(10)));

        v.recordFailure();
        v.recordFailure();
        assertFalse(v.isExhausted(5));
        for (int i = 0; i < 3; i++) v.recordFailure();
        assertTrue(v.isExhausted(5));

        v.markVerified("tokenhash", sent.plusMinutes(1), Duration.ofMinutes(30));
        assertTrue(v.isVerifiedWith("tokenhash", sent.plusMinutes(30)));
        assertFalse(v.isVerifiedWith("tokenhash", sent.plusMinutes(31)), "토큰은 30분까지만");
        assertFalse(v.isVerifiedWith("other", sent.plusMinutes(2)));

        v.reissue("hash2", sent.plusMinutes(2), Duration.ofMinutes(10));
        assertEquals(0, v.getAttempts());
        assertFalse(v.isVerifiedWith("tokenhash", sent.plusMinutes(3)), "다시 보내면 이전 인증은 무효");
        assertTrue(v.matchesCode("hash2"));
        assertFalse(v.matchesCode("hash1"));
    }

    @Test
    void 같은_IP는_정해진_횟수까지만_보낼_수_있다() {
        SendRateLimiter limiter = new SendRateLimiter(3, Duration.ofHours(1));
        assertTrue(limiter.tryAcquire("10.0.0.1"));
        assertTrue(limiter.tryAcquire("10.0.0.1"));
        assertTrue(limiter.tryAcquire("10.0.0.1"));
        assertFalse(limiter.tryAcquire("10.0.0.1"));
        assertTrue(limiter.tryAcquire("10.0.0.2"), "다른 IP 는 따로 센다");
    }

    @Test
    void 해시는_이메일과_값을_섞어_만들고_이메일은_소문자로_맞춘다() {
        assertEquals("a@example.com", EmailVerificationService.normalize("  A@Example.COM "));
        assertEquals(64, EmailVerificationService.hash("a@example.com", "123456").length());
        assertEquals(EmailVerificationService.hash("a@example.com", "123456"), EmailVerificationService.hash("a@example.com", "123456"));
        assertFalse(EmailVerificationService.hash("a@example.com", "123456").equals(EmailVerificationService.hash("b@example.com", "123456")));
    }
}
