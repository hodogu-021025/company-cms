package com.company.cms.common.security.jwt;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.user.dto.UserSecurityState;
import com.company.cms.domain.user.entity.UserStatus;
import com.company.cms.domain.user.service.UserSecurityStateService;
import io.jsonwebtoken.Claims;
import jakarta.persistence.EntityNotFoundException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;

@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    // JWT의 iat는 초 단위로 내림되는 반면 passwordChangedAt은 나노초까지 저장되므로,
    // 비밀번호 변경 직후(같은 초 안) 발급된 토큰까지 오탐으로 거부하지 않도록 여유(grace)를 둔다.
    private static final long GRACE_SECONDS = 2;

    private final JwtTokenProvider jwtTokenProvider;
    private final UserSecurityStateService userSecurityStateService;

    @Override
    @SuppressWarnings("unchecked")
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        String token = resolveToken(request);

        if (token != null && jwtTokenProvider.isValid(token)) {
            Claims claims = jwtTokenProvider.parseClaims(token);
            String username = claims.getSubject();
            Long userId = claims.get("userId", Long.class);

            // 로그인 토큰만 받는다 (로그인 유지 토큰을 Bearer 로 보내면 인증하지 않는다 — userId 가 없어 500 이 나던 것도 막는다)
            UserSecurityState state = JwtTokenProvider.isAccessToken(claims) && userId != null ? currentState(userId, claims) : null;
            if (state != null) {
                // 권한은 토큰에 적힌 것이 아니라 지금 DB 의 것 (권한을 빼면 바로 막힌다)
                Set<String> roleSet = state.roles();
                List<SimpleGrantedAuthority> authorities = roleSet.stream().map(SimpleGrantedAuthority::new).toList();

                AuthenticatedUser principal = new AuthenticatedUser(userId, username, roleSet);
                UsernamePasswordAuthenticationToken authentication =
                        new UsernamePasswordAuthenticationToken(principal, null, authorities);
                SecurityContextHolder.getContext().setAuthentication(authentication);
            }
        }

        filterChain.doFilter(request, response);
    }

    // 계정이 사용 중이 아니거나(잠김·비활성), 이 토큰이 마지막 비밀번호 변경 이전에 발급됐다면 서명이 유효해도 거부한다(null).
    // JWT는 무상태라 개별 토큰을 직접 폐기할 수 없으므로, 매 요청마다(캐시로 저렴하게) 이 상태를 확인해
    // "비밀번호 변경/계정 잠금/권한 회수가 access token 만료 시각까지 기다리지 않고 즉시 반영"되도록 한다.
    private UserSecurityState currentState(Long userId, Claims claims) {
        UserSecurityState state;
        try {
            state = userSecurityStateService.getSecurityState(userId);
        } catch (EntityNotFoundException e) {
            return null;
        }

        if (state.status() != UserStatus.ACTIVE) {
            return null;
        }

        LocalDateTime issuedAt = claims.getIssuedAt().toInstant().atZone(ZoneId.systemDefault()).toLocalDateTime();
        return issuedAt.isBefore(state.passwordChangedAt().minusSeconds(GRACE_SECONDS)) ? null : state;
    }

    private String resolveToken(HttpServletRequest request) {
        String bearer = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (bearer != null && bearer.startsWith("Bearer ")) {
            return bearer.substring(7);
        }
        return null;
    }

    // OncePerRequestFilter는 기본적으로 ERROR 디스패치(response.sendError()로 인한 /error 내부 포워딩)를 건너뛴다.
    // 그러면 403을 의도한 응답이 /error 재진입 시 익명 상태로 취급되어 401로 덮어써지므로, 이 필터는 ERROR 디스패치에서도 반드시 실행되어야 한다.
    @Override
    protected boolean shouldNotFilterErrorDispatch() {
        return false;
    }
}
