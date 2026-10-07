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
//  - 코드 확인은 행을 잠그고 하며(동시에 보내도 틀린 횟수가 빠짐없이 쌓인다), 같은 IP 에서 한 시간에 VERIFY_PER_IP_PER_HOUR 번까지
@Service
public class EmailVerificationService {

    private static final Logger log = LoggerFactory.getLogger(EmailVerificationService.class);

    static final Duration CODE_TTL = Duration.ofMinutes(10);
    static final Duration RESEND_INTERVAL = Duration.ofSeconds(60);
    static final Duration TOKEN_TTL = Duration.ofMinutes(30);
    static final int MAX_ATTEMPTS = 5;
    // 같은 IP 에서 한 시간에 할 수 있는 코드 확인 수 (여러 이메일에 걸쳐 코드를 맞혀 보는 것을 늦춘다. 사람이 쓰기엔 넉넉하다)
    static final int VERIFY_PER_IP_PER_HOUR = 30;

    private static final SecureRandom RANDOM = new SecureRandom();

    private final EmailVerificationRepository repository;
    private final UserRepository userRepository;
    private final VerificationMailer mailer;
    private final SendRateLimiter ipLimiter;
    // 이메일(과 용도)마다 하루에 보낼 수 있는 인증 메일 수. 코드당 5번, 60초마다 재발송을 몇 주씩 되풀이하며
    // 재설정 코드를 맞히는 것을 막는다 (하루 10통이면 한 달에 맞힐 확률이 0.2% 아래)
    private final SendRateLimiter dailyPerEmail = new SendRateLimiter(MAX_SENDS_PER_EMAIL_PER_DAY, Duration.ofDays(1));
    private final SendRateLimiter verifyIpLimiter = new SendRateLimiter(VERIFY_PER_IP_PER_HOUR, Duration.ofHours(1));
    static final int MAX_SENDS_PER_EMAIL_PER_DAY = 10;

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
        if (!ipLimiter.tryAcquire(clientIp)) {
            throw new TooManyRequestsException("인증 메일 요청이 너무 많습니다. 한 시간 뒤에 다시 시도해주세요.");
        }
        issueCode(normalize(rawEmail), purpose, false);
    }

    // 비밀번호 재설정 코드: 아이디·이메일이 맞을 때만 부른다 (AccountRecoveryService). IP 한도는 부르는 쪽이 맞든 안 맞든
    // 똑같이 세고, 재발송 간격·하루 상한에 걸려도 429 없이 조용히 넘어간다 — 안 맞는 조합은 늘 200 이라,
    // 맞는 조합만 두 번째 요청에서 429 가 나면 그 아이디와 이메일이 한 계정의 것인지 드러났다
    @Transactional
    public void sendPasswordResetCodeQuietly(String rawEmail) {
        issueCode(normalize(rawEmail), VerificationPurpose.PASSWORD_RESET, true);
    }

    private void issueCode(String email, VerificationPurpose purpose, boolean quietOnLimit) {
        LocalDateTime now = LocalDateTime.now();
        // 재발송 간격과 하루 상한은 가입 여부를 가리기 전에 본다 — 가입된 이메일만 두 번째 요청이 통과하면
        // 응답(200/429)으로 가입 여부가 드러났다. 그래서 가입된 이메일도 기록을 남겨 같은 간격을 적용한다
        Optional<EmailVerification> existing = repository.findByEmailAndPurpose(email, purpose);
        if (existing.isPresent()) {
            long sinceLast = Duration.between(existing.get().getLastSentAt(), now).getSeconds();
            if (sinceLast < RESEND_INTERVAL.getSeconds()) {
                if (quietOnLimit) return;
                throw new TooManyRequestsException("인증코드는 " + (RESEND_INTERVAL.getSeconds() - sinceLast) + "초 뒤에 다시 받을 수 있습니다.");
            }
        }
        if (!dailyPerEmail.tryAcquire(purpose + "|" + email)) {
            if (quietOnLimit) return;
            throw new TooManyRequestsException("이 이메일로 오늘 보낼 수 있는 인증 메일을 모두 보냈습니다. 내일 다시 시도해주세요.");
        }
        String code = newCode();
        String codeHash = hash(email, code);
        if (existing.isPresent()) {
            existing.get().reissue(codeHash, now, CODE_TTL);
        } else {
            repository.save(new EmailVerification(email, purpose, codeHash, now, CODE_TTL));
        }
        // 이미 가입된 이메일: 화면에는 똑같이 "보냈습니다"라고 답하고, 코드는 보내지 않은 채(맞힐 수 없는 값만 남긴다)
        // 메일함 주인에게만 이미 계정이 있다고 알린다
        if (purpose == VerificationPurpose.SIGNUP && userRepository.existsByEmail(email)) {
            mailer.sendAlreadyRegistered(email);
            return;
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

    // 화면(컨트롤러)에서 부르는 확인: 같은 IP 의 확인 횟수를 센다
    @Transactional(noRollbackFor = InvalidVerificationCodeException.class)
    public String verify(String rawEmail, String rawCode, VerificationPurpose purpose, String clientIp) {
        if (!verifyIpLimiter.tryAcquire(clientIp)) {
            throw new TooManyRequestsException("인증코드 확인 요청이 너무 많습니다. 한 시간 뒤에 다시 시도해주세요.");
        }
        return verify(rawEmail, rawCode, purpose);
    }

    @Transactional(noRollbackFor = InvalidVerificationCodeException.class)
    public String verify(String rawEmail, String rawCode, VerificationPurpose purpose) {
        String email = normalize(rawEmail);
        EmailVerification verification = repository.findForUpdate(email, purpose)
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
        EmailVerification verification = repository.findForUpdate(email, purpose).orElse(null);
        if (verification == null || token == null || !verification.isVerifiedWith(hash(email, token), LocalDateTime.now())) {
            throw new IllegalArgumentException("이메일 인증이 필요합니다. 인증코드를 다시 확인해주세요.");
        }
        repository.delete(verification);
    }

    // 새벽에 하루 넘게 지난 행을 정리한다
    @Transactional
    public void purgeStale() {
        int removed = repository.deleteStale(LocalDateTime.now().minusDays(1));
        if (removed > 0) log.info("만료된 이메일 인증 {}건 정리", removed);
    }

    public static String normalize(String email) {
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
