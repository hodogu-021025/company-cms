package com.company.cms.domain.stream.service;

import com.company.cms.domain.stream.event.IntranetStreamEvent;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

// 인트라넷 실시간 신호 전송 (docs/sse-migration.md D5).
// 트랜잭션이 커밋된 뒤에만 보낸다. 커밋 전에 보내면 받는 쪽이 아직 저장되지 않은 데이터를 다시 읽는다. 롤백되면 보내지 않는다.
// 트랜잭션 밖에서 발행된 신호(fallbackExecution)는 바로 보낸다.
// 전송이 실패해도 이미 저장된 작업이 오류로 보이지 않도록 로그만 남긴다 (신호는 부가 기능이고, 화면은 대비 폴링으로 따라온다).
@Component
@RequiredArgsConstructor
public class IntranetStreamPublisher {

    private static final Logger log = LoggerFactory.getLogger(IntranetStreamPublisher.class);

    private final IntranetStreamRegistry streamRegistry;

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void publish(IntranetStreamEvent event) {
        try {
            if (event.allStaff()) {
                streamRegistry.sendToAll(event.type().wire(), event.data());
            } else if (!event.recipientIds().isEmpty()) {
                streamRegistry.sendToUsers(event.recipientIds(), event.type().wire(), event.data());
            }
        } catch (RuntimeException e) {
            log.warn("인트라넷 실시간 신호를 보내지 못했습니다: {}", event, e);
        }
    }
}
