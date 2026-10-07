package com.company.cms.domain.user.service;

import com.company.cms.common.exception.TooManyRequestsException;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.VerificationPurpose;
import com.company.cms.domain.user.mail.VerificationMailer;
import com.company.cms.domain.user.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.util.Optional;

// 아이디 찾기와 비밀번호 재설정. 둘 다 "계정이 있는지"를 화면에 드러내지 않는다 —
// 있으면 메일함으로만 알리고, 없으면 조용히 넘어가며, 응답 문구는 같다
@Service
public class AccountRecoveryService {

    private final UserRepository userRepository;
    private final EmailVerificationService verificationService;
    private final VerificationMailer mailer;
    private final PasswordEncoder passwordEncoder;
    private final UserSecurityStateService userSecurityStateService;
    private final SendRateLimiter ipLimiter;
    private final LoginThrottle loginThrottle;
    private final RefreshTokenService refreshTokenService;
    private final com.company.cms.domain.stream.service.IntranetStreamRegistry streamRegistry;

    public AccountRecoveryService(UserRepository userRepository, EmailVerificationService verificationService, VerificationMailer mailer,
                                  PasswordEncoder passwordEncoder, UserSecurityStateService userSecurityStateService,
                                  LoginThrottle loginThrottle, RefreshTokenService refreshTokenService,
                                  com.company.cms.domain.stream.service.IntranetStreamRegistry streamRegistry,
                                  @Value("${app.mail.verification.max-sends-per-ip-per-hour:10}") int maxSendsPerIpPerHour) {
        this.userRepository = userRepository;
        this.verificationService = verificationService;
        this.mailer = mailer;
        this.passwordEncoder = passwordEncoder;
        this.userSecurityStateService = userSecurityStateService;
        this.loginThrottle = loginThrottle;
        this.refreshTokenService = refreshTokenService;
        this.streamRegistry = streamRegistry;
        this.ipLimiter = new SendRateLimiter(maxSendsPerIpPerHour, Duration.ofHours(1));
    }

    // 아이디 찾기: 그 이메일로 가입된 계정이 있으면 아이디를 메일로 보낸다
    @Transactional(readOnly = true)
    public void sendUsernameReminder(String rawEmail, String clientIp) {
        String email = EmailVerificationService.normalize(rawEmail);
        if (!ipLimiter.tryAcquire(clientIp)) {
            throw new TooManyRequestsException("요청이 너무 많습니다. 한 시간 뒤에 다시 시도해주세요.");
        }
        userRepository.findByEmailIgnoreCase(email).ifPresent(user -> mailer.sendUsernameReminder(email, user.getUsername()));
    }

    // 비밀번호 재설정 1단계: 아이디와 이메일이 한 계정의 것일 때만 코드를 보낸다
    @Transactional
    public void sendPasswordResetCode(String username, String rawEmail, String clientIp) {
        String email = EmailVerificationService.normalize(rawEmail);
        // IP 한도는 아이디·이메일이 맞든 안 맞든 같은 기준으로 먼저 센다 (응답으로 조합이 맞는지 드러나지 않게)
        if (!ipLimiter.tryAcquire(clientIp)) {
            throw new TooManyRequestsException("요청이 너무 많습니다. 한 시간 뒤에 다시 시도해주세요.");
        }
        Optional<User> user = userRepository.findByUsername(username == null ? "" : username.strip())
                .filter(found -> EmailVerificationService.normalize(found.getEmail()).equals(email));
        // 안 맞으면 조용히 넘어가고, 맞아도 재발송 간격·하루 상한에 걸리면 조용히 넘어간다 (화면 답은 늘 같다)
        user.ifPresent(found -> verificationService.sendPasswordResetCodeQuietly(email));
    }

    // 2단계: 코드 확인 → 재설정 토큰
    public String verifyPasswordResetCode(String email, String code, String clientIp) {
        return verificationService.verify(email, code, VerificationPurpose.PASSWORD_RESET, clientIp);
    }

    // 3단계: 토큰과 새 비밀번호로 바꾼다. 다른 곳에서 살아 있던 로그인은 passwordChangedAt 검사로 끊긴다
    @Transactional
    public void resetPassword(String rawEmail, String token, String newPassword) {
        if (newPassword == null || newPassword.length() < 8) {
            throw new IllegalArgumentException("새 비밀번호는 8자 이상이어야 합니다.");
        }
        String email = EmailVerificationService.normalize(rawEmail);
        verificationService.consume(email, token, VerificationPurpose.PASSWORD_RESET);
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new IllegalArgumentException("이메일 인증이 필요합니다. 인증코드를 다시 확인해주세요."));
        user.changePassword(passwordEncoder.encode(newPassword));
        // 그 주소로 받은 코드를 맞혀 재설정했으니 이메일도 인증된 것이다 (인증 기록이 없던 예전 계정도 여기서 채워진다)
        if (!user.isEmailVerified()) {
            user.markEmailVerified(java.time.LocalDateTime.now());
        }
        // 비밀번호를 잊어 로그인에 여러 번 실패했을 수 있으니 실패 횟수와 로그인 막힘(모든 IP)을 지운다 (관리자 잠금은 풀지 않는다)
        user.resetFailedLoginAttempts();
        loginThrottle.clearAccount(user.getUsername());
        // 비밀번호를 잃어버렸다면 누가 로그인해 있을 수도 있으니 모든 기기의 로그인 유지를 끝낸다
        refreshTokenService.revokeAllForUser(user.getId());
        userSecurityStateService.evict(user.getId());
        streamRegistry.closeUserAfterCommit(user.getId(), com.company.cms.domain.stream.service.IntranetStreamRegistry.CloseReason.REVOKED);
    }
}
