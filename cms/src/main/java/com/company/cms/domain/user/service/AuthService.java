package com.company.cms.domain.user.service;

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

    // 로그인 실패로 던지는 예외는 전부 롤백 대상에서 빼야 한다. BadCredentialsException 만 지정하면 5회째 실패로
    // 계정이 잠기며 던지는 LockedException 에서 트랜잭션이 롤백돼 실패 횟수와 LOCKED 상태가 통째로 사라진다.
    @Transactional(noRollbackFor = AuthenticationException.class)
    public TokenResponse login(LoginRequest request) {
        User user = userRepository.findByUsernameWithRoles(request.username())
                .orElseThrow(() -> new BadCredentialsException("아이디 또는 비밀번호가 일치하지 않습니다."));

        if (user.getStatus() == UserStatus.LOCKED) {
            throw new LockedException("계정이 잠겨 있습니다. 관리자에게 문의하세요.");
        }

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            user.increaseFailedLoginAttempts();
            // 5회째 실패로 LOCKED 가 됐을 수 있으므로, 이미 발급된 access token 이 캐시된 옛 상태로 계속 통과하지 않도록 즉시 무효화한다.
            userSecurityStateService.evict(user.getId());

            // 잠기게 만든 바로 그 시도는 위의 "이미 잠김" 분기가 아니라 여기를 타므로, 잠겼다는 사실을 안내한다.
            if (user.getStatus() == UserStatus.LOCKED) {
                throw new LockedException("비밀번호를 %d회 잘못 입력하여 계정이 잠겼습니다. 관리자에게 문의하세요."
                        .formatted(User.MAX_FAILED_LOGIN_ATTEMPTS));
            }
            throw new BadCredentialsException("아이디 또는 비밀번호가 일치하지 않습니다. (%d/%d회 실패)"
                    .formatted(user.getFailedLoginAttempts(), User.MAX_FAILED_LOGIN_ATTEMPTS));
        }

        user.recordLoginSuccess();

        List<String> roles = user.getUserRoles().stream()
                .map(userRole -> userRole.getRole().getRoleName())
                .toList();

        String accessToken = jwtTokenProvider.createAccessToken(user.getId(), user.getUsername(), roles);
        String refreshToken = jwtTokenProvider.createRefreshToken(user.getId());

        return new TokenResponse(accessToken, refreshToken, CurrentUserResponse.from(user, roles));
    }

    public TokenResponse refresh(String refreshToken) {
        if (!jwtTokenProvider.isValid(refreshToken)) {
            throw new BadCredentialsException("유효하지 않은 리프레시 토큰입니다.");
        }

        Claims claims = jwtTokenProvider.parseClaims(refreshToken);

        Long userId;
        try {
            userId = Long.valueOf(claims.getSubject());
        } catch (NumberFormatException e) {
            throw new BadCredentialsException("유효하지 않은 리프레시 토큰입니다.");
        }

        User user = userRepository.findByIdWithRoles(userId)
                .orElseThrow(() -> new BadCredentialsException("유효하지 않은 리프레시 토큰입니다."));

        if (user.getStatus() == UserStatus.LOCKED) {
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

        // 재사용 공격 방지를 위해 refresh 시점에도 새 리프레시 토큰으로 교체(rotation)한다.
        String newAccessToken = jwtTokenProvider.createAccessToken(user.getId(), user.getUsername(), roles);
        String newRefreshToken = jwtTokenProvider.createRefreshToken(user.getId());

        return new TokenResponse(newAccessToken, newRefreshToken, CurrentUserResponse.from(user, roles));
    }

    @Transactional
    public void changePassword(Long userId, String currentPassword, String newPassword) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BadCredentialsException("사용자를 찾을 수 없습니다."));

        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw new BadCredentialsException("현재 비밀번호가 일치하지 않습니다.");
        }
        if (newPassword == null || newPassword.length() < 8) {
            throw new IllegalArgumentException("새 비밀번호는 8자 이상이어야 합니다.");
        }

        user.changePassword(passwordEncoder.encode(newPassword));
        userSecurityStateService.evict(userId);
    }
}
