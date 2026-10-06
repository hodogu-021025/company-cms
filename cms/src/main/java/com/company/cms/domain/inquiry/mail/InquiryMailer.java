package com.company.cms.domain.inquiry.mail;

// 문의한 고객에게 보내는 메일 통로. 운영은 SMTP(SmtpInquiryMailer), 메일 비밀번호가 없는 로컬·테스트는
// 로그에 남기는 LoggingInquiryMailer 가 쓰인다 (MailConfig 가 다른 메일과 같은 기준으로 고른다)
public interface InquiryMailer {
    // 답변 등록 안내. 답변 내용은 싣지 않는다 (문의 이메일 칸은 인증하지 않아 잘못 적은 주소로 갈 수 있다)
    void sendAnswered(String to, String inquirerName, String subject, Long inquiryId);
}
