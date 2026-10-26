package com.company.cms.common.config;

import com.company.cms.domain.user.mail.LoggingVerificationMailer;
import com.company.cms.domain.user.mail.SmtpVerificationMailer;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.mail.javamail.JavaMailSender;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

// 메일 통로 고르기: 비밀번호가 있고 app.mail.send 가 꺼져 있지 않을 때만 실제 발송(SMTP), 아니면 로그로 남긴다.
// 로컬 개발(local 프로필)은 application.yml 에서 send=false 라 비밀번호가 있어도 실제 메일이 나가지 않는다
class MailConfigTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(MailConfig.class)
            .withBean(JavaMailSender.class, () -> mock(JavaMailSender.class))
            .withPropertyValues("app.mail.from=STAR <noreply@example.com>", "app.public-url=https://star.example.com");

    @Test
    void 비밀번호가_있으면_실제로_보낸다() {
        runner.withPropertyValues("spring.mail.password=secret").run(context -> {
            assertThat(context).hasSingleBean(SmtpVerificationMailer.class);
            assertThat(context).doesNotHaveBean(LoggingVerificationMailer.class);
        });
    }

    @Test
    void 비밀번호가_있어도_send_가_꺼져_있으면_로그로만_남긴다() {
        runner.withPropertyValues("spring.mail.password=secret", "app.mail.send=false").run(context -> {
            assertThat(context).hasSingleBean(LoggingVerificationMailer.class);
            assertThat(context).doesNotHaveBean(SmtpVerificationMailer.class);
        });
    }

    @Test
    void 비밀번호가_없으면_로그로만_남긴다() {
        runner.run(context -> assertThat(context).hasSingleBean(LoggingVerificationMailer.class));
    }
}
