package com.company.cms.domain.career.mail;

import com.company.cms.domain.career.entity.ApplicationStatus;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.web.util.HtmlUtils;

import java.nio.charset.StandardCharsets;

// SMTP(Resend)로 지원자에게 실제 메일을 보낸다. 발송은 비동기라 접수·상태 변경 요청이 SMTP 왕복을 기다리지 않는다.
// 비동기라 예외가 호출한 쪽으로 돌아가지 않으므로 여기서 로그로 남긴다
public class SmtpCareerMailer implements CareerMailer {

    private static final Logger log = LoggerFactory.getLogger(SmtpCareerMailer.class);

    private final JavaMailSender mailSender;
    private final String from;
    // 메일의 "지원현황 보기" 링크. 사이트 주소는 app.public-url 설정에서 받는다 (도메인이 바뀌어도 코드는 그대로)
    private final String statusUrl;

    public SmtpCareerMailer(JavaMailSender mailSender, String from, String publicUrl) {
        this.mailSender = mailSender;
        this.from = from;
        this.statusUrl = withoutTrailingSlash(publicUrl) + "/careers/applications";
    }

    // 문의 메일(SmtpInquiryMailer)도 같은 규칙으로 주소를 만든다
    public static String withoutTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    @Async
    @Override
    public void sendReceived(String to, String applicantName, String postingTitle) {
        String html = """
                <div style="font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1f2933">
                  <p style="font-size:20px;font-weight:700;margin:0 0 20px">지원서가 최종 제출되었습니다</p>
                  <p style="font-size:14px;line-height:1.7;margin:0 0 20px">%s님, 적성검사를 통과해 <strong>%s</strong> 포지션 지원서가 최종 제출되었습니다.<br>
                  채용 담당자가 서류를 검토한 뒤 결과를 이 이메일로 안내드립니다. 진행 상태는 아래에서 언제든 확인할 수 있습니다.</p>
                  <p style="margin:0 0 24px"><a href="%s" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#2563eb;color:#fff;font-weight:700;text-decoration:none">지원현황 보기</a></p>
                  <p style="font-size:12px;line-height:1.6;color:#6b7785;margin:0">본인이 지원한 적이 없다면 이 메일은 무시하셔도 됩니다.</p>
                </div>
                """.formatted(escape(applicantName), escape(postingTitle), statusUrl);
        send(to, "[STAR 채용] 지원서 접수 안내 - " + postingTitle, html);
    }

    @Async
    @Override
    public void sendResult(String to, String applicantName, String postingTitle, ApplicationStatus result, java.util.function.Consumer<Boolean> done) {
        boolean accepted = result == ApplicationStatus.ACCEPTED;
        String title = accepted ? "합격을 축하드립니다" : "채용 결과 안내";
        String body = accepted
                ? "%s님, <strong>%s</strong> 포지션 전형에 <strong>합격</strong>하셨습니다.<br>다음 단계 일정은 계정에 등록된 연락처로 담당자가 따로 연락드립니다."
                : "%s님, <strong>%s</strong> 포지션에 지원해 주셔서 감사합니다.<br>신중히 검토했으나 아쉽게도 이번에는 함께하지 못하게 되었습니다. 앞으로의 여정을 응원하며, 다음 기회에 다시 뵙기를 바랍니다.";
        String html = """
                <div style="font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1f2933">
                  <p style="font-size:20px;font-weight:700;margin:0 0 20px">%s</p>
                  <p style="font-size:14px;line-height:1.7;margin:0 0 20px">%s</p>
                  <p style="margin:0 0 24px"><a href="%s" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#2563eb;color:#fff;font-weight:700;text-decoration:none">지원현황 보기</a></p>
                  <p style="font-size:12px;line-height:1.6;color:#6b7785;margin:0">문의는 홈페이지의 문의하기를 이용해 주세요.</p>
                </div>
                """.formatted(title, body.formatted(escape(applicantName), escape(postingTitle)), statusUrl);
        boolean sent = send(to, "[STAR 채용] " + (accepted ? "합격 안내" : "전형 결과 안내") + " - " + postingTitle, html);
        try {
            done.accept(sent);
        } catch (RuntimeException e) {
            log.error("채용 결과 메일의 발송 상태를 적지 못했습니다", e);
        }
    }

    @Async
    @Override
    public void sendTestFailed(String to, String applicantName, String postingTitle, String reason) {
        String why = switch (reason) {
            case "TIME_OVER" -> "제한 시간 안에 답안을 제출하지 않아";
            case "NOT_TAKEN" -> "공고 마감일까지 적성검사를 응시하지 않아";
            default -> "적성검사 기준을 충족하지 못해";
        };
        String html = """
                <div style="font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1f2933">
                  <p style="font-size:20px;font-weight:700;margin:0 0 20px">적성검사 결과 안내</p>
                  <p style="font-size:14px;line-height:1.7;margin:0 0 20px">%s님, <strong>%s</strong> 포지션에 지원해 주셔서 감사합니다.<br>
                  %s 이번 지원은 접수되지 않았습니다. 다음 채용 기간에 다시 지원해 주세요.</p>
                  <p style="margin:0 0 24px"><a href="%s" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#2563eb;color:#fff;font-weight:700;text-decoration:none">지원현황 보기</a></p>
                </div>
                """.formatted(escape(applicantName), escape(postingTitle), why, statusUrl);
        send(to, "[STAR 채용] 적성검사 결과 안내 - " + postingTitle, html);
    }

    private static String escape(String text) {
        return HtmlUtils.htmlEscape(text == null ? "" : text);
    }

    // 운영 로그에 지원자 이메일을 그대로 남기지 않는다: "ab***@example.com"
    static String maskEmail(String email) {
        if (email == null) return "***";
        int at = email.indexOf('@');
        if (at <= 0) return "***";
        String local = email.substring(0, at);
        return (local.length() <= 2 ? local.substring(0, 1) : local.substring(0, 2)) + "***" + email.substring(at);
    }

    // 보냈으면 true
    private boolean send(String to, String subject, String html) {
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(html, true);
            mailSender.send(message);
            log.info("채용 메일 발송: to={} subject={}", maskEmail(to), subject);
            return true;
        } catch (MessagingException | MailException e) {
            log.error("채용 메일 발송 실패: to={} subject={}", maskEmail(to), subject, e);
            return false;
        }
    }
}
