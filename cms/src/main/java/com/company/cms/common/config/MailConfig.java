package com.company.cms.common.config;

import com.company.cms.domain.career.mail.LoggingCareerMailer;
import com.company.cms.domain.career.mail.SmtpCareerMailer;
import com.company.cms.domain.user.mail.LoggingVerificationMailer;
import com.company.cms.domain.user.mail.SmtpVerificationMailer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mail.javamail.JavaMailSender;

// 회원가입 인증 메일을 어디로 보낼지 고른다.
//  - spring.mail.password(MAIL_PASSWORD) 가 있으면 SMTP 로 실제 발송 (Resend: smtp.resend.com:465, 사용자명 resend, 비밀번호 = API 키)
//  - 없으면(로컬 기본, 테스트) 메일 대신 로그에 코드를 찍는다
@Configuration
public class MailConfig {

    @Bean
    @ConditionalOnExpression("!'${spring.mail.password:}'.isBlank()")
    public SmtpVerificationMailer smtpVerificationMailer(JavaMailSender mailSender, @Value("${app.mail.from}") String from) {
        return new SmtpVerificationMailer(mailSender, from);
    }

    @Bean
    @ConditionalOnExpression("'${spring.mail.password:}'.isBlank()")
    public LoggingVerificationMailer loggingVerificationMailer() {
        return new LoggingVerificationMailer();
    }

    // 채용 지원자 메일(접수 확인·결과 안내)도 같은 기준으로 고른다
    @Bean
    @ConditionalOnExpression("!'${spring.mail.password:}'.isBlank()")
    public SmtpCareerMailer smtpCareerMailer(JavaMailSender mailSender, @Value("${app.mail.from}") String from) {
        return new SmtpCareerMailer(mailSender, from);
    }

    @Bean
    @ConditionalOnExpression("'${spring.mail.password:}'.isBlank()")
    public LoggingCareerMailer loggingCareerMailer() {
        return new LoggingCareerMailer();
    }

    // 문의 답변 안내 메일도 같은 기준으로 고른다
    @Bean
    @ConditionalOnExpression("!'${spring.mail.password:}'.isBlank()")
    public com.company.cms.domain.inquiry.mail.SmtpInquiryMailer smtpInquiryMailer(JavaMailSender mailSender, @Value("${app.mail.from}") String from) {
        return new com.company.cms.domain.inquiry.mail.SmtpInquiryMailer(mailSender, from);
    }

    @Bean
    @ConditionalOnExpression("'${spring.mail.password:}'.isBlank()")
    public com.company.cms.domain.inquiry.mail.LoggingInquiryMailer loggingInquiryMailer() {
        return new com.company.cms.domain.inquiry.mail.LoggingInquiryMailer();
    }
}
