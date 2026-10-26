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
//  - 없거나 app.mail.send 가 false 면(로컬 개발·테스트) 메일 대신 로그에 남긴다. 로컬(local 프로필)은 기본이 false 다:
//    개발 PC 는 운영 DB 를 함께 써서, 시험하다 보면 실제 사람(시험 계정 주소 포함)에게 메일이 나갔다 (application.yml 참고). 운영(prod)에서는 비어 있으면 서버를 띄우지 않는다
//    (예전에는 조용히 로그 쪽으로 바뀌어 회원가입·비밀번호 재설정 코드가 서버 로그에 그대로 남았다)
@Configuration
public class MailConfig {

    @Bean
    @ConditionalOnExpression("!'${spring.mail.password:}'.isBlank() and ${app.mail.send:true}")
    public SmtpVerificationMailer smtpVerificationMailer(JavaMailSender mailSender, @Value("${app.mail.from}") String from) {
        return new SmtpVerificationMailer(mailSender, from);
    }

    @Bean
    @ConditionalOnExpression("'${spring.mail.password:}'.isBlank() or !${app.mail.send:true}")
    public LoggingVerificationMailer loggingVerificationMailer(org.springframework.core.env.Environment environment) {
        if (environment.matchesProfiles("prod")) {
            throw new IllegalStateException("운영(prod)에서는 MAIL_PASSWORD 가 필요합니다. 비어 있으면 인증코드가 메일 대신 로그에 남습니다.");
        }
        return new LoggingVerificationMailer();
    }

    // 채용 지원자 메일(접수 확인·결과 안내)도 같은 기준으로 고른다
    @Bean
    @ConditionalOnExpression("!'${spring.mail.password:}'.isBlank() and ${app.mail.send:true}")
    public SmtpCareerMailer smtpCareerMailer(JavaMailSender mailSender, @Value("${app.mail.from}") String from,
                                             @Value("${app.public-url}") String publicUrl) {
        return new SmtpCareerMailer(mailSender, from, publicUrl);
    }

    @Bean
    @ConditionalOnExpression("'${spring.mail.password:}'.isBlank() or !${app.mail.send:true}")
    public LoggingCareerMailer loggingCareerMailer() {
        return new LoggingCareerMailer();
    }

    // 문의 답변 안내 메일도 같은 기준으로 고른다
    @Bean
    @ConditionalOnExpression("!'${spring.mail.password:}'.isBlank() and ${app.mail.send:true}")
    public com.company.cms.domain.inquiry.mail.SmtpInquiryMailer smtpInquiryMailer(JavaMailSender mailSender, @Value("${app.mail.from}") String from,
                                                                                    @Value("${app.public-url}") String publicUrl) {
        return new com.company.cms.domain.inquiry.mail.SmtpInquiryMailer(mailSender, from, publicUrl);
    }

    @Bean
    @ConditionalOnExpression("'${spring.mail.password:}'.isBlank() or !${app.mail.send:true}")
    public com.company.cms.domain.inquiry.mail.LoggingInquiryMailer loggingInquiryMailer() {
        return new com.company.cms.domain.inquiry.mail.LoggingInquiryMailer();
    }
}
