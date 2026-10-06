package com.company.cms.domain.inquiry.mail;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

// 메일 비밀번호(MAIL_PASSWORD)가 없는 로컬·테스트용. 메일 대신 로그에 남기고, 테스트가 읽을 수 있게 기억해 둔다
public class LoggingInquiryMailer implements InquiryMailer {

    private static final Logger log = LoggerFactory.getLogger(LoggingInquiryMailer.class);

    public record Sent(String to, String subject, Long inquiryId) {
    }

    private final List<Sent> answered = new CopyOnWriteArrayList<>();

    @Override
    public void sendAnswered(String to, String inquirerName, String subject, Long inquiryId) {
        answered.add(new Sent(to, subject, inquiryId));
        log.info("[메일 대신 로그] {} 에게 문의 답변 등록 안내 (문의 {}) — MAIL_PASSWORD 를 설정하면 실제 메일로 나간다", to, inquiryId);
    }

    public List<Sent> answeredMails() {
        return List.copyOf(answered);
    }
}
