package com.company.cms.domain.user.service;

import com.company.cms.common.exception.TooManyRequestsException;
import com.company.cms.common.security.jwt.JwtTokenProvider;
import com.company.cms.domain.user.dto.CurrentUserResponse;
import com.company.cms.domain.user.dto.LoginRequest;
import com.company.cms.domain.user.dto.TokenResponse;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserStatus;
import com.company.cms.domain.user.repository.UserRepository;
import io.jsonwebtoken.Claims;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import com.company.cms.domain.stream.service.IntranetStreamRegistry;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final UserSecurityStateService userSecurityStateService;
    private final LoginThrottle loginThrottle;
    private final RefreshTokenService refreshTokenService;
    private final IntranetStreamRegistry streamRegistry;

    // 없는 아이디에도 비밀번호 대조를 한 번 해서, 응답 시간으로 계정이 있는지 알아낼 수 없게 한다
    private volatile String dummyHash;

    private String dummyHash() {
        String hash = dummyHash;
        if (hash == null) {
            hash = passwordEncoder.encode("login-timing-equalizer");
            dummyHash = hash;
        }
        return hash;
    }

    // 로그인. 실패 제한은 계정 전체가 아니라 "이 계정을 이 IP 에서" 단위다 (LoginThrottle).
    // 없는 아이디와 틀린 비밀번호는 같은 문구·같은 횟수 안내로 답해, 계정이 있는지 알아낼 수 없게 한다.
    // 관리자가 잠근 계정은 비밀번호를 맞혔을 때만 잠겼다고 알린다 (틀린 비밀번호로는 잠김 여부도 알 수 없게)
    @Transactional(noRollbackFor = AuthenticationException.class)
    public TokenResponse login(LoginRequest request, String clientIp) {
        Duration blocked = loginThrottle.blockedFor(request.username(), clientIp);
        if (blocked != null) {
            throw new TooManyRequestsException(blockedMessage(blocked));
        }

        User user = userRepository.findByUsernameWithRoles(request.username()).orElse(null);
        boolean matches = passwordEncoder.matches(request.password(), user != null ? user.getPasswordHash() : dummyHash());
        if (user == null || !matches) {
            int failures = loginThrottle.recordFailure(request.username(), clientIp);
            if (failures == 0) {
                throw new TooManyRequestsException(blockedMessage(loginThrottle.blockedFor(request.username(), clientIp)));
            }
            throw new BadCredentialsException("아이디 또는 비밀번호가 일치하지 않습니다. (%d/%d회 실패)"
                    .formatted(failures, LoginThrottle.MAX_FAILURES));
        }

        // 잠김(관리자)·비활성 계정은 로그인하지 못한다
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new LockedException("계정이 잠겨 있습니다. 관리자에게 문의하세요.");
        }

        loginThrottle.recordSuccess(request.username(), clientIp);
        user.recordLoginSuccess();

        List<String> roles = user.getUserRoles().stream()
                .map(userRole -> userRole.getRole().getRoleName())
                .toList();

        String accessToken = jwtTokenProvider.createAccessToken(user.getId(), user.getUsername(), roles);
        String refreshToken = refreshTokenService.issueNew(user.getId(), request.persistent());

        return new TokenResponse(accessToken, refreshToken, CurrentUserResponse.from(user, roles), request.persistent());
    }

    private static String blockedMessage(Duration left) {
        return "로그인 시도가 너무 많습니다. %d분 뒤에 다시 시도하거나 비밀번호 찾기로 재설정해 주세요.".formatted(LoginThrottle.minutes(left));
    }

    // 갱신에 실패해 던지는 예외에서도 재사용 탐지(계열 폐기)는 남아야 하므로 인증 예외는 되돌리지 않는다
    @Transactional(noRollbackFor = AuthenticationException.class)
    public TokenResponse refresh(String refreshToken) {
        if (!jwtTokenProvider.isValid(refreshToken)) {
            throw new BadCredentialsException("유효하지 않은 리프레시 토큰입니다.");
        }

        Claims claims = jwtTokenProvider.parseClaims(refreshToken);
        // 로그인 유지 토큰만 받는다 (로그인 토큰을 넣으면 그 sub(아이디)를 사용자 번호로 잘못 읽었다)
        if (!JwtTokenProvider.isRefreshToken(claims)) {
            throw new BadCredentialsException("유효하지 않은 리프레시 토큰입니다.");
        }

        Long userId;
        try {
            userId = Long.valueOf(claims.getSubject());
        } catch (NumberFormatException e) {
            throw new BadCredentialsException("유효하지 않은 리프레시 토큰입니다.");
        }

        User user = userRepository.findByIdWithRoles(userId)
                .orElseThrow(() -> new BadCredentialsException("유효하지 않은 리프레시 토큰입니다."));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new LockedException("계정이 잠겨 있습니다. 관리자에게 문의하세요.");
        }

        // 비밀번호 변경 이전에 발급된 리프레시 토큰은 거부한다. JWT는 무상태라 개별 토큰을 직접
        // 폐기할 수 없으므로, 이 방식으로 "비밀번호 변경 시 기존 세션 강제 종료"를 구현한다.
        // JWT의 iat는 초 단위로 내림되는 반면 passwordChangedAt은 나노초까지 저장되므로,
        // 비밀번호 변경 직후(같은 초 안) 재로그인한 새 토큰까지 오탐으로 거부하지 않도록 여유(grace)를 둔다.
        LocalDateTime issuedAt = claims.getIssuedAt().toInstant().atZone(ZoneId.systemDefault()).toLocalDateTime();
        if (issuedAt.isBefore(user.getPasswordChangedAt().minusSeconds(2))) {
            throw new BadCredentialsException("비밀번호가 변경되어 다시 로그인해야 합니다.");
        }

        List<String> roles = user.getUserRoles().stream()
                .map(userRole -> userRole.getRole().getRoleName())
                .toList();

        // 쓴 토큰은 "사용됨"으로 바꾸고 같은 계열의 새 토큰을 준다. 이미 쓴 토큰이 다시 오면 계열 전체를 폐기한다 (RefreshTokenService)
        boolean persistent = JwtTokenProvider.isPersistent(claims);
        String newRefreshToken = refreshTokenService.rotate(claims, user.getId(), persistent);
        String newAccessToken = jwtTokenProvider.createAccessToken(user.getId(), user.getUsername(), roles);

        return new TokenResponse(newAccessToken, newRefreshToken, CurrentUserResponse.from(user, roles), persistent);
    }

    @Transactional
    public void changePassword(Long userId, String currentPassword, String newPassword) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BadCredentialsException("사용자를 찾을 수 없습니다."));

        // 사용자마다 5번 틀리면 15분 막는다 (LoginThrottle.recheckPassword)
        if (!loginThrottle.recheckPassword(userId, () -> currentPassword != null && passwordEncoder.matches(currentPassword, user.getPasswordHash()))) {
            throw new BadCredentialsException("현재 비밀번호가 일치하지 않습니다.");
        }
        if (newPassword == null || newPassword.length() < 8) {
            throw new IllegalArgumentException("새 비밀번호는 8자 이상이어야 합니다.");
        }

        user.changePassword(passwordEncoder.encode(newPassword));
        userSecurityStateService.evict(userId);
        // 다른 기기의 로그인 유지도 끝낸다 (이 기기는 다시 로그인한다). 실시간 연결도 닫아 이전 기기가 "온라인"으로 남지 않게 한다
        refreshTokenService.revokeAllForUser(userId);
        streamRegistry.closeUserAfterCommit(userId, IntranetStreamRegistry.CloseReason.REVOKED);
    }

    // 로그아웃: 쿠키의 로그인 유지 토큰 계열을 서버에서도 폐기한다 (쿠키만 지우면 새어 나간 토큰이 7일 동안 살아 있었다)
    @Transactional
    public void logout(String refreshToken) {
        refreshTokenService.revokeFamilyOf(refreshToken);
    }
}
