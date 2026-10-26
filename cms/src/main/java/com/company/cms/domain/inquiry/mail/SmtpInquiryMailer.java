package com.company.cms.domain.inquiry.mail;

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

// 문의 답변 등록 안내를 SMTP 로 보낸다. 보내기 실패는 로그만 남긴다 (답변 등록은 이미 끝났다)
public class SmtpInquiryMailer implements InquiryMailer {

    private static final Logger log = LoggerFactory.getLogger(SmtpInquiryMailer.class);

    private final JavaMailSender mailSender;
    private final String from;
    // 메일의 "답변 보기" 링크 앞부분. 사이트 주소는 app.public-url 설정에서 받는다
    private final String detailUrl;

    public SmtpInquiryMailer(JavaMailSender mailSender, String from, String publicUrl) {
        this.mailSender = mailSender;
        this.from = from;
        this.detailUrl = com.company.cms.domain.career.mail.SmtpCareerMailer.withoutTrailingSlash(publicUrl) + "/inquiries/";
    }

    @Async
    @Override
    public void sendAnswered(String to, String inquirerName, String subject, Long inquiryId) {
        String html = """
                <div style="font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1f2933">
                  <p style="font-size:20px;font-weight:700;margin:0 0 20px">문의에 답변이 등록되었습니다</p>
                  <p style="font-size:14px;line-height:1.7;margin:0 0 20px">%s님, 남겨 주신 문의 <strong>%s</strong>에 담당자가 답변했습니다.<br>
                  답변 내용은 로그인한 뒤 아래에서 확인할 수 있습니다.</p>
                  <p style="margin:0 0 24px"><a href="%s" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#2563eb;color:#fff;font-weight:700;text-decoration:none">답변 보기</a></p>
                  <p style="font-size:12px;line-height:1.6;color:#6b7785;margin:0">본인이 문의한 적이 없다면 이 메일은 무시하셔도 됩니다.</p>
                </div>
                """.formatted(escape(inquirerName), escape(subject), detailUrl + inquiryId);
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(to);
            helper.setSubject("[STAR] 문의에 답변이 등록되었습니다");
            helper.setText(html, true);
            mailSender.send(message);
            log.info("문의 답변 안내 메일 발송: to={} inquiryId={}", to, inquiryId);
        } catch (MessagingException | MailException e) {
            log.error("문의 답변 안내 메일 발송 실패: to={} inquiryId={}", to, inquiryId, e);
        }
    }

    private static String escape(String text) {
        return HtmlUtils.htmlEscape(text == null ? "" : text);
    }
}
