package com.company.cms.common.security.stream;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.stream.service.StreamTicketService;
import com.company.cms.domain.user.entity.UserStatus;
import com.company.cms.domain.user.service.UserSecurityStateService;
import jakarta.persistence.EntityNotFoundException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

// GET /api/intranet/stream?ticket=... 의 인증 (docs/sse-migration.md 6절).
// EventSource 는 헤더를 못 붙이므로 1회용 티켓을 꺼내 발급 때의 사용자로 인증을 세운다. 이후 권한 검사는
// SecurityConfig 의 /api/intranet/** 규칙이 그대로 한다. 티켓이 없거나 틀리면 아무것도 하지 않아 401 이 난다.
// 연결 순간에도 계정 잠금을 한 번 더 확인한다 (티켓을 받은 뒤 30초 안에 잠겼을 수 있다).
@Component
@RequiredArgsConstructor
public class StreamTicketFilter extends OncePerRequestFilter {

    public static final String STREAM_PATH = "/api/intranet/stream";
    // 티켓은 한 번 쓰면 사라지므로, 같은 요청이 /error 로 다시 들어올 때는 이미 세운 사용자를 다시 쓴다
    static final String PRINCIPAL_ATTRIBUTE = StreamTicketFilter.class.getName() + ".principal";

    private final StreamTicketService ticketService;
    private final UserSecurityStateService userSecurityStateService;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (request.getAttribute(PRINCIPAL_ATTRIBUTE) != null) return false;
        return !(HttpMethod.GET.matches(request.getMethod()) && STREAM_PATH.equals(request.getRequestURI()));
    }

    // JwtAuthenticationFilter 와 같은 이유: /error 재진입 때 익명으로 보이면 403 이 401 로 덮인다
    @Override
    protected boolean shouldNotFilterErrorDispatch() {
        return false;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        AuthenticatedUser principal = (AuthenticatedUser) request.getAttribute(PRINCIPAL_ATTRIBUTE);
        if (principal == null) {
            principal = ticketService.consume(request.getParameter("ticket")).filter(this::isNotLocked).orElse(null);
            if (principal != null) {
                request.setAttribute(PRINCIPAL_ATTRIBUTE, principal);
            }
        }

        if (principal != null && SecurityContextHolder.getContext().getAuthentication() == null) {
            List<SimpleGrantedAuthority> authorities = principal.roles().stream().map(SimpleGrantedAuthority::new).toList();
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(principal, null, authorities));
        }

        filterChain.doFilter(request, response);
    }

    private boolean isNotLocked(AuthenticatedUser user) {
        try {
            return userSecurityStateService.getSecurityState(user.userId()).status() == UserStatus.ACTIVE;
        } catch (EntityNotFoundException e) {
            return false;
        }
    }
}
