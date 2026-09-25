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
    private static final String STATUS_URL = "https://hdg3383.com/careers/applications";

    private final JavaMailSender mailSender;
    private final String from;

    public SmtpCareerMailer(JavaMailSender mailSender, String from) {
        this.mailSender = mailSender;
        this.from = from;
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
                """.formatted(escape(applicantName), escape(postingTitle), STATUS_URL);
        send(to, "[STAR 채용] 지원서 접수 안내 - " + postingTitle, html);
    }

    @Async
    @Override
    public void sendResult(String to, String applicantName, String postingTitle, ApplicationStatus result) {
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
                """.formatted(title, body.formatted(escape(applicantName), escape(postingTitle)), STATUS_URL);
        send(to, "[STAR 채용] " + (accepted ? "합격 안내" : "전형 결과 안내") + " - " + postingTitle, html);
    }

    @Async
    @Override
    public void sendTestInvite(String to, String applicantName, String postingTitle, java.time.LocalDate deadline, long applicationId) {
        String until = deadline == null ? "" : "<br>응시 기한은 공고 마감일인 <strong>" + deadline + "</strong>까지입니다.";
        String html = """
                <div style="font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1f2933">
                  <p style="font-size:20px;font-weight:700;margin:0 0 20px">적성검사를 통과해야 최종 제출됩니다</p>
                  <p style="font-size:14px;line-height:1.7;margin:0 0 20px">%s님, <strong>%s</strong> 포지션 이력서가 저장되었습니다.<br>
                  적성검사(30분, 객관식)를 통과하면 지원서가 최종 제출됩니다. 검사는 한 번만 응시할 수 있습니다.%s</p>
                  <p style="margin:0 0 24px"><a href="%s/%d/test" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#2563eb;color:#fff;font-weight:700;text-decoration:none">적성검사 응시하기</a></p>
                  <p style="font-size:12px;line-height:1.6;color:#6b7785;margin:0">본인이 지원한 적이 없다면 이 메일은 무시하셔도 됩니다.</p>
                </div>
                """.formatted(escape(applicantName), escape(postingTitle), until, STATUS_URL, applicationId);
        send(to, "[STAR 채용] 적성검사 안내 - " + postingTitle, html);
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
                """.formatted(escape(applicantName), escape(postingTitle), why, STATUS_URL);
        send(to, "[STAR 채용] 적성검사 결과 안내 - " + postingTitle, html);
    }

    private static String escape(String text) {
        return HtmlUtils.htmlEscape(text == null ? "" : text);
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
            log.info("채용 메일 발송: to={} subject={}", to, subject);
        } catch (MessagingException | MailException e) {
            log.error("채용 메일 발송 실패: to={} subject={}", to, subject, e);
        }
    }
}
