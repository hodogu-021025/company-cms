package com.company.cms.common.security.jwt;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.List;

// 로그인 토큰(access)과 로그인 유지 토큰(refresh)은 같은 키로 서명하므로 typ 클레임으로 종류를 표시하고,
// 받는 쪽마다 맞는 종류만 받는다. 예전에는 표시가 없어 access 를 refresh 자리에 넣으면 access 의 sub(아이디)를
// 사용자 번호로 읽어, 숫자 아이디로 가입한 사람이 그 번호의 다른 사람(관리자 등) 토큰을 받을 수 있었다
@Component
public class JwtTokenProvider {

    public static final String TYPE_CLAIM = "typ";
    public static final String ACCESS = "access";
    public static final String REFRESH = "refresh";
    public static final String PERSISTENT_CLAIM = "rm";
    // 로그인 유지 토큰의 계열(한 번의 로그인에서 이어지는 토큰들). 토큰 번호는 표준 jti 에 둔다 (RefreshTokenService)
    public static final String FAMILY_CLAIM = "fam";
    // 그 계열(처음 로그인)이 시작된 시각 (epoch 초). 갱신해도 그대로 이어 실어, 로그인 유지의 최대 기간을 잰다
    public static final String FAMILY_START_CLAIM = "fst";

    // 자동 로그인으로 받은 로그인 유지 토큰인지 (표시가 없는 옛 토큰은 모두 7일짜리였다)
    public static boolean isPersistent(Claims claims) {
        Boolean persistent = claims.get(PERSISTENT_CLAIM, Boolean.class);
        return persistent == null || persistent;
    }

    private final SecretKey key;
    private final long accessTokenExpirationMs;
    private final long refreshTokenExpirationMs;

    public JwtTokenProvider(
            @Value("${jwt.secret}") String secret,
            @Value("${jwt.access-token-expiration}") long accessTokenExpirationMs,
            @Value("${jwt.refresh-token-expiration}") long refreshTokenExpirationMs) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.accessTokenExpirationMs = accessTokenExpirationMs;
        this.refreshTokenExpirationMs = refreshTokenExpirationMs;
    }

    public String createAccessToken(Long userId, String username, List<String> roles) {
        Date now = new Date();
        return Jwts.builder()
                .subject(username)
                .claim(TYPE_CLAIM, ACCESS)
                .claim("userId", userId)
                .claim("roles", roles)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + accessTokenExpirationMs))
                .signWith(key)
                .compact();
    }

    // persistent: 자동 로그인 여부. 로그인 유지를 이어 갈 때(refresh) 같은 종류의 쿠키로 다시 주려고 토큰에 적어 둔다
    public String createRefreshToken(Long userId, boolean persistent, String familyId, String tokenId) {
        return createRefreshToken(userId, persistent, familyId, tokenId, java.time.Instant.now(), refreshTokenExpirationMs);
    }

    // familyStartedAt: 그 계열의 처음 로그인 시각, lifetimeMs: 이 토큰의 수명 (최대 기간 끝에 맞춰 줄어들 수 있다)
    public String createRefreshToken(Long userId, boolean persistent, String familyId, String tokenId,
                                     java.time.Instant familyStartedAt, long lifetimeMs) {
        Date now = new Date();
        return Jwts.builder()
                .id(tokenId)
                .subject(String.valueOf(userId))
                .claim(FAMILY_CLAIM, familyId)
                .claim(FAMILY_START_CLAIM, familyStartedAt.getEpochSecond())
                .claim(TYPE_CLAIM, REFRESH)
                .claim(PERSISTENT_CLAIM, persistent)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + lifetimeMs))
                .signWith(key)
                .compact();
    }

    public long getRefreshTokenExpirationMs() {
        return refreshTokenExpirationMs;
    }

    public Claims parseClaims(String token) {
        return Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    // 종류 표시가 없는 옛 토큰(이 변경 전에 발급, 로그인 유지 토큰은 최대 7일)은 userId 클레임으로 가른다 —
    // 로그인 토큰에만 있다. 그 7일이 지나면 표시 없는 토큰은 더 이상 없다
    public static boolean isAccessToken(Claims claims) {
        Object type = claims.get(TYPE_CLAIM);
        return type == null ? claims.get("userId") != null : ACCESS.equals(type);
    }

    public static boolean isRefreshToken(Claims claims) {
        Object type = claims.get(TYPE_CLAIM);
        return type == null ? claims.get("userId") == null : REFRESH.equals(type);
    }

    public boolean isValid(String token) {
        try {
            parseClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }
}
