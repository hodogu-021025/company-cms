package com.company.cms.domain.career.mail;

import com.company.cms.domain.career.entity.ApplicationStatus;

// 채용 지원자에게 보내는 메일 통로. 운영은 SMTP(SmtpCareerMailer), 메일 비밀번호가 없는 로컬·테스트는
// 로그에 남기는 LoggingCareerMailer 가 쓰인다 (MailConfig 가 VerificationMailer 와 같은 기준으로 고른다)
public interface CareerMailer {
    // 접수 확인: 지원서가 들어왔고 지원현황에서 진행 상태를 볼 수 있다고 알린다
    void sendReceived(String to, String applicantName, String postingTitle);

    // 이력서 제출 직후: 적성검사를 마쳐야 접수된다는 안내와 응시 링크. deadline 이 null 이면 상시 공고(기한 없음)
    void sendTestInvite(String to, String applicantName, String postingTitle, java.time.LocalDate deadline, long applicationId);

    // 적성검사 불합격 (reason: WRONG_REQUIRED 필수 오답, TIME_OVER 시간 초과, NOT_TAKEN 기한 내 미응시)
    void sendTestFailed(String to, String applicantName, String postingTitle, String reason);

    // 결과 안내: 관리자가 합격/불합격을 확정해 보내기로 했을 때
    void sendResult(String to, String applicantName, String postingTitle, ApplicationStatus result);
}
