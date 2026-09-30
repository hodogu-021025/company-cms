package com.company.cms.domain.user.mail;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

// 메일 비밀번호(MAIL_PASSWORD)가 없는 로컬·테스트용. 메일 대신 로그에 코드를 찍고, 테스트가 읽을 수 있게 기억해 둔다
public class LoggingVerificationMailer implements VerificationMailer {

    private static final Logger log = LoggerFactory.getLogger(LoggingVerificationMailer.class);

    private final Map<String, String> lastCodes = new ConcurrentHashMap<>();
    private final Map<String, String> lastResetCodes = new ConcurrentHashMap<>();
    private final Map<String, String> lastUsernames = new ConcurrentHashMap<>();
    private final Map<String, String> emailChangeNotices = new ConcurrentHashMap<>();
    private final List<String> alreadyRegistered = new ArrayList<>();

    @Override
    public void sendCode(String to, String code, Duration validFor) {
        lastCodes.put(to, code);
        log.info("[메일 대신 로그] {} 의 회원가입 인증코드: {} ({}분 유효) — MAIL_PASSWORD 를 설정하면 실제 메일로 나간다", to, code, validFor.toMinutes());
    }

    @Override
    public void sendAlreadyRegistered(String to) {
        synchronized (alreadyRegistered) {
            alreadyRegistered.add(to);
        }
        log.info("[메일 대신 로그] {} 는 이미 가입된 이메일 (안내 메일 대신 로그)", to);
    }

    @Override
    public void sendUsernameReminder(String to, String username) {
        lastUsernames.put(to, username);
        log.info("[메일 대신 로그] {} 의 아이디 안내: {}", to, username);
    }

    @Override
    public void sendPasswordResetCode(String to, String code, Duration validFor) {
        lastResetCodes.put(to, code);
        log.info("[메일 대신 로그] {} 의 비밀번호 재설정 인증코드: {} ({}분 유효)", to, code, validFor.toMinutes());
    }

    @Override
    public void sendEmailChanged(String oldEmail, String newEmail) {
        emailChangeNotices.put(oldEmail, newEmail);
        log.info("[메일 대신 로그] {} 로 이메일 변경 알림 (새 주소 {})", oldEmail, newEmail);
    }

    public String emailChangeNoticeFor(String oldEmail) {
        return emailChangeNotices.get(oldEmail);
    }

    public String lastResetCodeFor(String email) {
        return lastResetCodes.get(email);
    }

    public String lastUsernameFor(String email) {
        return lastUsernames.get(email);
    }

    public String lastCodeFor(String email) {
        return lastCodes.get(email);
    }

    public List<String> alreadyRegisteredNotices() {
        synchronized (alreadyRegistered) {
            return List.copyOf(alreadyRegistered);
        }
    }

    public void clear() {
        lastCodes.clear();
        lastResetCodes.clear();
        lastUsernames.clear();
        emailChangeNotices.clear();
        synchronized (alreadyRegistered) {
            alreadyRegistered.clear();
        }
    }
}
