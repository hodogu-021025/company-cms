package com.company.cms.domain.user.mail;

import java.time.Duration;

// 회원가입 이메일 인증 메일을 보내는 통로. 운영은 SMTP(SmtpVerificationMailer), 메일 비밀번호가 없는 로컬·테스트는
// 로그에 코드를 찍는 LoggingVerificationMailer 가 쓰인다 (MailConfig 가 고른다)
public interface VerificationMailer {

    // 인증코드 메일
    void sendCode(String to, String code, Duration validFor);

    // 이미 가입된 이메일로 코드를 요청했을 때: 화면에는 똑같이 "보냈습니다"라고 답하고(가입 여부가 새지 않게),
    // 메일함 주인에게만 이미 계정이 있다고 알린다
    void sendAlreadyRegistered(String to);

    // 아이디 찾기: 그 이메일로 가입된 아이디를 알려준다
    void sendUsernameReminder(String to, String username);

    // 비밀번호 재설정 인증코드
    void sendPasswordResetCode(String to, String code, Duration validFor);

    // 계정 이메일이 바뀌었을 때 옛 주소로 보내는 알림 (본인이 바꾼 게 아니면 알아챌 수 있게)
    void sendEmailChanged(String oldEmail, String newEmail);
}
