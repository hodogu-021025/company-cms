package com.company.cms.domain.user.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;

// 이메일 인증 한 건(회원가입·비밀번호 재설정). 이메일·용도당 한 행이고, 재발송하면 같은 행을 새 코드로 덮어쓴다.
// 코드·토큰은 해시만 저장한다 (DB 가 새어도 코드를 알 수 없게).
@Entity
@Table(name = "email_verifications")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class EmailVerification extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "verification_id")
    private Long id;

    @Column(name = "email", length = 100, nullable = false)
    private String email;

    // 회원가입인지 비밀번호 재설정인지. (email, purpose) 가 유일하다
    @Enumerated(EnumType.STRING)
    @Column(name = "purpose", length = 20, nullable = false)
    private VerificationPurpose purpose;

    @Column(name = "code_hash", length = 64, nullable = false)
    private String codeHash;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @Column(name = "attempts", nullable = false)
    private int attempts;

    @Column(name = "last_sent_at", nullable = false)
    private LocalDateTime lastSentAt;

    // 코드를 맞힌 뒤 가입 요청에 실어 보내는 토큰. 가입이 끝나면 행째로 지운다
    @Column(name = "verified_token_hash", length = 64)
    private String verifiedTokenHash;

    @Column(name = "verified_until")
    private LocalDateTime verifiedUntil;

    public EmailVerification(String email, VerificationPurpose purpose, String codeHash, LocalDateTime now, Duration validFor) {
        this.email = email;
        this.purpose = purpose;
        reissue(codeHash, now, validFor);
    }

    // 새 코드로 다시 시작한다. 틀린 횟수와 이전 인증 결과는 지운다
    public void reissue(String codeHash, LocalDateTime now, Duration validFor) {
        this.codeHash = codeHash;
        this.expiresAt = now.plus(validFor);
        this.lastSentAt = now;
        this.attempts = 0;
        this.verifiedTokenHash = null;
        this.verifiedUntil = null;
    }

    public boolean isExpired(LocalDateTime now) {
        return !now.isBefore(expiresAt);
    }

    public boolean isExhausted(int maxAttempts) {
        return attempts >= maxAttempts;
    }

    // 해시 비교는 길이·내용 차이가 시간으로 새지 않게 상수 시간으로 한다
    public boolean matchesCode(String codeHash) {
        return constantTimeEquals(this.codeHash, codeHash);
    }

    public void recordFailure() {
        this.attempts++;
    }

    public void markVerified(String tokenHash, LocalDateTime now, Duration validFor) {
        this.verifiedTokenHash = tokenHash;
        this.verifiedUntil = now.plus(validFor);
    }

    public boolean isVerifiedWith(String tokenHash, LocalDateTime now) {
        return verifiedTokenHash != null && verifiedUntil != null && now.isBefore(verifiedUntil)
                && constantTimeEquals(verifiedTokenHash, tokenHash);
    }

    private static boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null) return false;
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }
}
