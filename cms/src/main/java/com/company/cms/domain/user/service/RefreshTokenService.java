package com.company.cms.domain.user.service;

import com.company.cms.common.security.jwt.JwtTokenProvider;
import com.company.cms.domain.user.entity.RefreshToken;
import com.company.cms.domain.user.repository.RefreshTokenRepository;
import io.jsonwebtoken.Claims;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.UUID;

// 로그인 유지 토큰의 서버 쪽 기록: 발급, 갱신 때 교체(rotation), 재사용 탐지, 폐기.
// - 로그인할 때 새 계열(family)을 열고, 갱신할 때마다 쓴 토큰을 "사용됨"으로 표시하고 같은 계열의 새 토큰을 준다
// - 이미 쓴 토큰이 다시 오면 탈취로 보고 그 계열 전체를 폐기한다 (훔친 쪽과 주인 쪽 모두 다시 로그인해야 한다).
//   단, 여러 탭이 같은 쿠키로 거의 동시에 갱신하는 것은 흔하므로 쓴 지 REUSE_GRACE 안이면 봐준다
// - 로그아웃은 그 계열을, 비밀번호 변경·재설정·잠금은 그 사람의 모든 토큰을 폐기한다
// 시각은 이 표 안에서만 비교하므로 공용 시계(Clock)를 쓴다
@Service
@RequiredArgsConstructor
public class RefreshTokenService {

    static final Duration REUSE_GRACE = Duration.ofSeconds(30);
    public static final String REUSED_MESSAGE = "보안을 위해 로그인이 해제되었습니다. 다시 로그인해 주세요.";
    private static final String INVALID_MESSAGE = "유효하지 않은 리프레시 토큰입니다.";

    private final RefreshTokenRepository repository;
    private final JwtTokenProvider jwtTokenProvider;
    private final Clock clock;

    // 새 로그인: 새 계열의 첫 토큰
    @Transactional
    public String issueNew(Long userId, boolean persistent) {
        return issue(userId, persistent, UUID.randomUUID().toString());
    }

    // 갱신: 들고 온 토큰을 "사용됨"으로 바꾸고 같은 계열의 새 토큰을 준다.
    // 표시가 없는 옛 토큰(이 기능 전에 발급, 최대 7일)은 기록이 없으니 새 계열로 옮겨 준다 (그래서 배포로 로그아웃되지 않는다)
    @Transactional(noRollbackFor = BadCredentialsException.class)
    public String rotate(Claims claims, Long userId, boolean persistent) {
        String tokenId = claims.getId();
        String familyId = claims.get(JwtTokenProvider.FAMILY_CLAIM, String.class);
        if (tokenId == null || familyId == null) {
            return issueNew(userId, persistent);
        }
        LocalDateTime now = LocalDateTime.now(clock);
        RefreshToken token = repository.findByTokenHash(hash(tokenId))
                .orElseThrow(() -> new BadCredentialsException(INVALID_MESSAGE));
        if (!token.getUserId().equals(userId) || !token.getFamilyId().equals(familyId)) {
            throw new BadCredentialsException(INVALID_MESSAGE);
        }
        if (token.getRevokedAt() != null || !now.isBefore(token.getExpiresAt())) {
            throw new BadCredentialsException(INVALID_MESSAGE);
        }
        if (repository.markUsed(token.getId(), now) == 0) {
            // 이미 쓴 토큰: 방금(여러 탭의 동시 갱신)이면 봐주고, 아니면 재사용이라 계열 전체를 폐기한다
            RefreshToken current = repository.findById(token.getId()).orElseThrow(() -> new BadCredentialsException(INVALID_MESSAGE));
            boolean justUsed = current.getRevokedAt() == null && current.getUsedAt() != null
                    && !now.isAfter(current.getUsedAt().plus(REUSE_GRACE));
            if (!justUsed) {
                repository.revokeFamily(familyId, now);
                throw new BadCredentialsException(REUSED_MESSAGE);
            }
        }
        return issue(userId, persistent, familyId);
    }

    // 로그아웃: 그 계열을 폐기한다 (서명이 틀렸거나 옛 토큰이면 할 일이 없다)
    @Transactional
    public void revokeFamilyOf(String refreshToken) {
        if (refreshToken == null || !jwtTokenProvider.isValid(refreshToken)) return;
        Claims claims = jwtTokenProvider.parseClaims(refreshToken);
        String familyId = claims.get(JwtTokenProvider.FAMILY_CLAIM, String.class);
        if (JwtTokenProvider.isRefreshToken(claims) && familyId != null) {
            repository.revokeFamily(familyId, LocalDateTime.now(clock));
        }
    }

    // 비밀번호 변경·재설정·잠금: 그 사람이 받은 모든 로그인 유지 토큰을 폐기한다 (다른 기기의 로그인도 끝난다)
    @Transactional
    public void revokeAllForUser(Long userId) {
        repository.revokeAllForUser(userId, LocalDateTime.now(clock));
    }

    // 만료된 지 하루 지난 기록을 지운다 (BatchJobs 가 매일 부른다)
    @Transactional
    public int purgeExpired() {
        return repository.deleteExpiredBefore(LocalDateTime.now(clock).minusDays(1));
    }

    private String issue(Long userId, boolean persistent, String familyId) {
        String tokenId = UUID.randomUUID().toString();
        LocalDateTime now = LocalDateTime.now(clock);
        repository.save(new RefreshToken(userId, familyId, hash(tokenId), persistent, now,
                now.plus(Duration.ofMillis(jwtTokenProvider.getRefreshTokenExpirationMs()))));
        return jwtTokenProvider.createRefreshToken(userId, persistent, familyId, tokenId);
    }

    static String hash(String tokenId) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(tokenId.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
