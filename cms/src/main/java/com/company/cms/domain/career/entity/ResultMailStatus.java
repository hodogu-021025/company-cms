package com.company.cms.domain.career.entity;

// 결과 안내 메일(합격·불합격)의 발송 상태 (V60). 보내지 않았으면 null
public enum ResultMailStatus {
    // 보내는 중 (커밋 뒤 메일 서버에 보내고 결과를 적는다)
    PENDING,
    // 보냄 (notifiedAt 이 보낸 시각)
    SENT,
    // 메일 서버 오류로 못 보냄. 다시 보낼 수 있다
    FAILED
}
