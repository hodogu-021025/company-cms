package com.company.cms.domain.user.service;

import com.company.cms.common.exception.InvalidVerificationCodeException;
import com.company.cms.common.exception.TooManyRequestsException;
import com.company.cms.domain.user.entity.EmailVerification;
import com.company.cms.domain.user.entity.VerificationPurpose;
import com.company.cms.domain.user.mail.VerificationMailer;
import com.company.cms.domain.user.repository.EmailVerificationRepository;
import com.company.cms.domain.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Optional;

// 이메일 인증(회원가입·비밀번호 재설정): 코드 발송 → 코드 확인(토큰 발급) → 가입/재설정 때 토큰 소비.
//  - 코드는 6자리 숫자, 10분 유효, 5번 틀리면 폐기, 같은 이메일 재발송은 60초에 한 번
//  - 이미 가입된 이메일이면 코드를 만들지 않고 "이미 계정이 있다"는 메일만 보낸다. 화면 응답은 똑같아서 가입 여부가 새지 않는다
//  - 코드·토큰은 해시만 저장한다
@Service
public class EmailVerificationService {

    private static final Logger log = LoggerFactory.getLogger(EmailVerificationService.class);

    static final Duration CODE_TTL = Duration.ofMinutes(10);
    static final Duration RESEND_INTERVAL = Duration.ofSeconds(60);
    static final Duration TOKEN_TTL = Duration.ofMinutes(30);
    static final int MAX_ATTEMPTS = 5;

    private static final SecureRandom RANDOM = new SecureRandom();

    private final EmailVerificationRepository repository;
    private final UserRepository userRepository;
    private final VerificationMailer mailer;
    private final SendRateLimiter ipLimiter;

    public EmailVerificationService(EmailVerificationRepository repository, UserRepository userRepository, VerificationMailer mailer,
                                    @Value("${app.mail.verification.max-sends-per-ip-per-hour:10}") int maxSendsPerIpPerHour) {
        this.repository = repository;
        this.userRepository = userRepository;
        this.mailer = mailer;
        this.ipLimiter = new SendRateLimiter(maxSendsPerIpPerHour, Duration.ofHours(1));
    }

    // 회원가입용
    @Transactional
    public void sendCode(String rawEmail, String clientIp) {
        sendCode(rawEmail, clientIp, VerificationPurpose.SIGNUP);
    }

    @Transactional
    public void sendCode(String rawEmail, String clientIp, VerificationPurpose purpose) {
        String email = normalize(rawEmail);
        if (!ipLimiter.tryAcquire(clientIp)) {
            throw new TooManyRequestsException("인증 메일 요청이 너무 많습니다. 한 시간 뒤에 다시 시도해주세요.");
        }
        LocalDateTime now = LocalDateTime.now();
        if (purpose == VerificationPurpose.SIGNUP && userRepository.existsByEmail(email)) {
            mailer.sendAlreadyRegistered(email);
            return;
        }
        Optional<EmailVerification> existing = repository.findByEmailAndPurpose(email, purpose);
        if (existing.isPresent()) {
            long sinceLast = Duration.between(existing.get().getLastSentAt(), now).getSeconds();
            if (sinceLast < RESEND_INTERVAL.getSeconds()) {
                throw new TooManyRequestsException("인증코드는 " + (RESEND_INTERVAL.getSeconds() - sinceLast) + "초 뒤에 다시 받을 수 있습니다.");
            }
        }
        String code = newCode();
        String codeHash = hash(email, code);
        if (existing.isPresent()) {
            existing.get().reissue(codeHash, now, CODE_TTL);
        } else {
            repository.save(new EmailVerification(email, purpose, codeHash, now, CODE_TTL));
        }
        if (purpose == VerificationPurpose.PASSWORD_RESET) {
            mailer.sendPasswordResetCode(email, code, CODE_TTL);
        } else {
            mailer.sendCode(email, code, CODE_TTL);
        }
    }

    // 코드가 맞으면 가입 요청에 실을 토큰을 돌려준다. 틀린 횟수는 예외가 나도 남아야 하므로 그 예외만 되돌리지 않는다
    @Transactional(noRollbackFor = InvalidVerificationCodeException.class)
    public String verify(String rawEmail, String rawCode) {
        return verify(rawEmail, rawCode, VerificationPurpose.SIGNUP);
    }

    @Transactional(noRollbackFor = InvalidVerificationCodeException.class)
    public String verify(String rawEmail, String rawCode, VerificationPurpose purpose) {
        String email = normalize(rawEmail);
        EmailVerification verification = repository.findByEmailAndPurpose(email, purpose)
                .orElseThrow(() -> new IllegalArgumentException("먼저 인증코드를 요청해주세요."));
        LocalDateTime now = LocalDateTime.now();
        if (verification.isExpired(now)) {
            throw new IllegalArgumentException("인증코드가 만료되었습니다. 다시 요청해주세요.");
        }
        if (verification.isExhausted(MAX_ATTEMPTS)) {
            throw new IllegalArgumentException("틀린 횟수가 많아 인증코드를 폐기했습니다. 다시 요청해주세요.");
        }
        String code = rawCode == null ? "" : rawCode.strip();
        if (!verification.matchesCode(hash(email, code))) {
            verification.recordFailure();
            int left = MAX_ATTEMPTS - verification.getAttempts();
            throw new InvalidVerificationCodeException(left > 0
                    ? "인증코드가 올바르지 않습니다. (남은 횟수 " + left + "회)"
                    : "틀린 횟수가 많아 인증코드를 폐기했습니다. 다시 요청해주세요.");
        }
        String token = newToken();
        verification.markVerified(hash(email, token), now, TOKEN_TTL);
        return token;
    }

    // 가입 때 토큰을 확인하고 행을 지운다 (토큰은 한 번만 쓸 수 있다)
    @Transactional
    public void consume(String rawEmail, String token) {
        consume(rawEmail, token, VerificationPurpose.SIGNUP);
    }

    @Transactional
    public void consume(String rawEmail, String token, VerificationPurpose purpose) {
        String email = normalize(rawEmail);
        EmailVerification verification = repository.findByEmailAndPurpose(email, purpose).orElse(null);
        if (verification == null || token == null || !verification.isVerifiedWith(hash(email, token), LocalDateTime.now())) {
            throw new IllegalArgumentException("이메일 인증이 필요합니다. 인증코드를 다시 확인해주세요.");
        }
        repository.delete(verification);
    }

    // 새벽에 하루 넘게 지난 행을 정리한다
    @Scheduled(cron = "0 20 4 * * *")
    @Transactional
    public void purgeStale() {
        int removed = repository.deleteStale(LocalDateTime.now().minusDays(1));
        if (removed > 0) log.info("만료된 이메일 인증 {}건 정리", removed);
    }

    static String normalize(String email) {
        return email == null ? "" : email.strip().toLowerCase(Locale.ROOT);
    }

    private static String newCode() {
        return String.format("%06d", RANDOM.nextInt(1_000_000));
    }

    private static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    // 이메일을 섞어 해시하므로 같은 코드라도 이메일이 다르면 해시가 다르다
    static String hash(String email, String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest((email + ":" + value).getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
