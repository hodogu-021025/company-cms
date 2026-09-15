package com.company.cms.domain.stream.service;

import com.company.cms.domain.leave.event.LeaveChangedEvent;
import com.company.cms.domain.leave.event.LeaveDecidedEvent;
import com.company.cms.domain.stream.event.IntranetStreamEvent;
import com.company.cms.domain.user.repository.UserRoleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.HashSet;
import java.util.Set;

// 휴가 신청·취소·승인·반려를 알림 카드 신호로 바꾼다 (docs/sse-migration.md 5.2절).
// 받는 사람: 신청자 + 같은 부서 팀장 + 관리자 전원. 단계와 무관하게 모두에게 보낸다(재조회라 넉넉히 보내도 해가 없다).
// 휴가 코드에 받는 사람 계산을 넣지 않으려고 이벤트를 듣는다. 결정 트랜잭션 안에서 계산하고, 전송은 커밋 뒤에 한다.
// 쿼리: 수신자 id 한 번 (관리자와 그 부서 팀장을 함께)
@Component
@RequiredArgsConstructor
public class LeaveStreamNotifier {

    private final UserRoleRepository userRoleRepository;
    private final ApplicationEventPublisher eventPublisher;

    @EventListener
    public void onChanged(LeaveChangedEvent event) {
        publish(event.requesterId(), event.department());
    }

    @EventListener
    public void onDecided(LeaveDecidedEvent event) {
        publish(event.requesterId(), event.department());
    }

    private void publish(Long requesterId, String department) {
        Set<Long> recipients = new HashSet<>(userRoleRepository.findLeaveWatcherIds(department));
        recipients.add(requesterId);
        eventPublisher.publishEvent(IntranetStreamEvent.notifications(recipients, true));
    }
}
