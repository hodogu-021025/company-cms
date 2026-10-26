package com.company.cms.domain.career.mail;

import com.company.cms.domain.career.entity.ApplicationStatus;
import com.company.cms.domain.inquiry.mail.SmtpInquiryMailer;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.javamail.JavaMailSender;

import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// 메일 속 링크는 app.public-url 로 만든다. 도메인을 옮겨도(hdg3383.com → star.hdg3383.com) 설정만 바꾸면 되고,
// 끝에 / 를 붙여 적어도 주소에 // 가 생기지 않는다
class MailLinkTest {

    private static final String FROM = "STAR <noreply@example.com>";

    private static JavaMailSender sender() {
        JavaMailSender sender = mock(JavaMailSender.class);
        when(sender.createMimeMessage()).thenAnswer(invocation -> new MimeMessage(Session.getInstance(new Properties())));
        return sender;
    }

    private static String body(MimeMessage message) throws Exception {
        return (String) message.getContent();
    }

    @Test
    void 채용_메일의_지원현황_링크는_설정한_주소를_쓴다() throws Exception {
        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        JavaMailSender sender = sender();
        new SmtpCareerMailer(sender, FROM, "https://star.example.com/").sendReceived("a@example.com", "지원자", "백엔드 개발자");

        verify(sender).send(captor.capture());
        assertThat(body(captor.getValue())).contains("href=\"https://star.example.com/careers/applications\"");
    }

    @Test
    void 채용_결과_메일도_같은_주소를_쓴다() throws Exception {
        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        JavaMailSender sender = sender();
        new SmtpCareerMailer(sender, FROM, "https://star.example.com").sendResult("a@example.com", "지원자", "백엔드 개발자", ApplicationStatus.ACCEPTED, ok -> { });

        verify(sender).send(captor.capture());
        assertThat(body(captor.getValue())).contains("href=\"https://star.example.com/careers/applications\"");
    }

    @Test
    void 문의_답변_메일의_링크는_설정한_주소와_문의_번호로_만든다() throws Exception {
        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        JavaMailSender sender = sender();
        new SmtpInquiryMailer(sender, FROM, "https://star.example.com/").sendAnswered("a@example.com", "문의자", "요금 문의", 42L);

        verify(sender).send(captor.capture());
        assertThat(body(captor.getValue())).contains("href=\"https://star.example.com/inquiries/42\"");
    }
}
