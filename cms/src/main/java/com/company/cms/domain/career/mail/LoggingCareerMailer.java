package com.company.cms.domain.career.mail;

import com.company.cms.domain.career.entity.ApplicationStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

// 메일 비밀번호(MAIL_PASSWORD)가 없는 로컬·테스트용. 메일 대신 로그에 남기고, 테스트가 읽을 수 있게 기억해 둔다
public class LoggingCareerMailer implements CareerMailer {

    private static final Logger log = LoggerFactory.getLogger(LoggingCareerMailer.class);

    public record Sent(String to, String postingTitle, ApplicationStatus result) {
    }

    private final List<Sent> received = new CopyOnWriteArrayList<>();
    private final List<Sent> results = new CopyOnWriteArrayList<>();

    @Override
    public void sendReceived(String to, String applicantName, String postingTitle) {
        received.add(new Sent(to, postingTitle, null));
        log.info("[메일 대신 로그] {} 에게 접수 확인 ({}) — MAIL_PASSWORD 를 설정하면 실제 메일로 나간다", to, postingTitle);
    }

    @Override
    public void sendResult(String to, String applicantName, String postingTitle, ApplicationStatus result) {
        results.add(new Sent(to, postingTitle, result));
        log.info("[메일 대신 로그] {} 에게 결과 안내 ({}: {})", to, postingTitle, result);
    }

    public record TestMail(String to, String postingTitle, long applicationId, String failReason) {
    }

    private final List<TestMail> invites = new CopyOnWriteArrayList<>();
    private final List<TestMail> testFailures = new CopyOnWriteArrayList<>();

    @Override
    public void sendTestInvite(String to, String applicantName, String postingTitle, java.time.LocalDate deadline, long applicationId) {
        invites.add(new TestMail(to, postingTitle, applicationId, null));
        log.info("[메일 대신 로그] {} 에게 적성검사 안내 ({}, 기한 {}, /careers/applications/{}/test)", to, postingTitle, deadline, applicationId);
    }

    @Override
    public void sendTestFailed(String to, String applicantName, String postingTitle, String reason) {
        testFailures.add(new TestMail(to, postingTitle, 0, reason));
        log.info("[메일 대신 로그] {} 에게 적성검사 불합격 안내 ({}: {})", to, postingTitle, reason);
    }

    public List<TestMail> testInvites() {
        return List.copyOf(invites);
    }

    public List<TestMail> testFailureMails() {
        return List.copyOf(testFailures);
    }

    public List<Sent> receivedMails() {
        return List.copyOf(received);
    }

    public List<Sent> resultMails() {
        return List.copyOf(results);
    }
}
