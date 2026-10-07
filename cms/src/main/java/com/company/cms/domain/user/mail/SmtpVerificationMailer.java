package com.company.cms.domain.user.mail;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;

import java.nio.charset.StandardCharsets;
import java.time.Duration;

// SMTP(Resend 등)로 실제 메일을 보낸다. 발송은 비동기라 가입 화면이 SMTP 왕복을 기다리지 않는다.
// 비동기라 예외가 호출한 쪽으로 돌아가지 않으므로 여기서 로그로 남긴다
public class SmtpVerificationMailer implements VerificationMailer {

    private static final Logger log = LoggerFactory.getLogger(SmtpVerificationMailer.class);

    private final JavaMailSender mailSender;
    private final String from;

    public SmtpVerificationMailer(JavaMailSender mailSender, String from) {
        this.mailSender = mailSender;
        this.from = from;
    }

    @Async
    @Override
    public void sendCode(String to, String code, Duration validFor) {
        long minutes = validFor.toMinutes();
        String html = """
                <div style="font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1f2933">
                  <p style="font-size:20px;font-weight:700;margin:0 0 20px">STAR 회원가입 이메일 인증</p>
                  <p style="font-size:14px;line-height:1.6;margin:0 0 20px">아래 인증코드를 회원가입 화면에 입력해 주세요.<br>코드는 <strong>%d분</strong> 동안만 유효합니다.</p>
                  <p style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:18px 0;margin:0 0 24px;background:#f2f5f9;border-radius:10px">%s</p>
                  <p style="font-size:12px;line-height:1.6;color:#6b7785;margin:0">본인이 요청하지 않았다면 이 메일은 무시하셔도 됩니다. 코드를 다른 사람에게 알려주지 마세요.</p>
                </div>
                """.formatted(minutes, code);
        // 제목에는 코드를 넣지 않는다 (제목은 발송 로그·알림 미리보기에 그대로 남는다)
        send(to, "[STAR] 회원가입 인증코드", html);
    }

    @Async
    @Override
    public void sendAlreadyRegistered(String to) {
        String html = """
                <div style="font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1f2933">
                  <p style="font-size:20px;font-weight:700;margin:0 0 20px">이미 가입된 이메일입니다</p>
                  <p style="font-size:14px;line-height:1.6;margin:0 0 20px">이 이메일 주소로 STAR 회원가입 인증이 요청됐지만, 이미 이 주소로 가입된 계정이 있습니다.<br>기존 아이디로 로그인해 주세요.</p>
                  <p style="font-size:12px;line-height:1.6;color:#6b7785;margin:0">본인이 요청하지 않았다면 이 메일은 무시하셔도 됩니다.</p>
                </div>
                """;
        send(to, "[STAR] 이미 가입된 이메일입니다", html);
    }

    @Async
    @Override
    public void sendUsernameReminder(String to, String username) {
        String html = """
                <div style="font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1f2933">
                  <p style="font-size:20px;font-weight:700;margin:0 0 20px">STAR 아이디 안내</p>
                  <p style="font-size:14px;line-height:1.6;margin:0 0 20px">이 이메일로 가입된 아이디는 아래와 같습니다.</p>
                  <p style="font-size:24px;font-weight:700;text-align:center;padding:16px 0;margin:0 0 24px;background:#f2f5f9;border-radius:10px">%s</p>
                  <p style="font-size:12px;line-height:1.6;color:#6b7785;margin:0">본인이 요청하지 않았다면 이 메일은 무시하셔도 됩니다.</p>
                </div>
                """.formatted(username);
        send(to, "[STAR] 아이디 안내", html);
    }

    @Async
    @Override
    public void sendPasswordResetCode(String to, String code, Duration validFor) {
        long minutes = validFor.toMinutes();
        String html = """
                <div style="font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1f2933">
                  <p style="font-size:20px;font-weight:700;margin:0 0 20px">STAR 비밀번호 재설정</p>
                  <p style="font-size:14px;line-height:1.6;margin:0 0 20px">아래 인증코드를 비밀번호 재설정 화면에 입력해 주세요.<br>코드는 <strong>%d분</strong> 동안만 유효합니다.</p>
                  <p style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:18px 0;margin:0 0 24px;background:#f2f5f9;border-radius:10px">%s</p>
                  <p style="font-size:12px;line-height:1.6;color:#6b7785;margin:0">본인이 요청하지 않았다면 이 메일은 무시하셔도 됩니다. 비밀번호는 바뀌지 않습니다. 코드를 다른 사람에게 알려주지 마세요.</p>
                </div>
                """.formatted(minutes, code);
        send(to, "[STAR] 비밀번호 재설정 인증코드", html);
    }

    @Override
    public void sendEmailChanged(String oldEmail, String newEmail) {
        String masked = maskEmail(newEmail);
        String html = """
                <div style="font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1f2933">
                  <p style="font-size:20px;font-weight:700;margin:0 0 20px">계정 이메일이 바뀌었습니다</p>
                  <p style="font-size:14px;line-height:1.6;margin:0 0 20px">STAR 계정의 이메일이 이 주소에서 <b>%s</b> 로 바뀌었습니다.</p>
                  <p style="font-size:12px;line-height:1.6;color:#6b7785;margin:0">본인이 바꾼 것이 아니라면 바로 비밀번호를 바꾸고 고객센터로 알려 주세요.</p>
                </div>
                """.formatted(masked);
        send(oldEmail, "[STAR] 계정 이메일이 바뀌었습니다", html);
    }

    // 새 주소를 옛 주소로 보내는 알림에 그대로 적지 않는다 (옛 메일함이 남의 손에 있을 수도 있다): ab***@example.com
    private static String maskEmail(String email) {
        int at = email.indexOf('@');
        if (at <= 0) return "***";
        String local = email.substring(0, at);
        String visible = local.length() <= 2 ? local.substring(0, 1) : local.substring(0, 2);
        return visible + "***" + email.substring(at);
    }

    private void send(String to, String subject, String html) {
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(html, true);
            mailSender.send(message);
            log.info("인증 메일 발송: to={} subject={}", to, subject);
        } catch (MessagingException | MailException e) {
            log.error("인증 메일 발송 실패: to={} subject={}", to, subject, e);
        }
    }
}
