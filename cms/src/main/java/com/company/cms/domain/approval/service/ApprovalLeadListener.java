package com.company.cms.domain.approval.service;

import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

// 팀장이 빠진 부서의 결재 문서를 관리자에게 넘긴다. 계정 잠금·권한 변경·부서 이동이 커밋된 뒤에 보낸다:
// 알림을 저장하다 실패해도 그 변경이 되돌려지지 않게 (실패는 로그만 남긴다)
@Component
@RequiredArgsConstructor
public class ApprovalLeadListener {

    private static final Logger log = LoggerFactory.getLogger(ApprovalLeadListener.class);

    private final ApprovalService approvalService;

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onLeadLeft(LeadLeftEvent e) {
        try {
            approvalService.handOverToAdmins(e.department());
        } catch (RuntimeException ex) {
            log.warn("팀장이 빠진 부서의 결재 문서를 관리자에게 알리지 못했습니다: department={}", e.department(), ex);
        }
    }
}
