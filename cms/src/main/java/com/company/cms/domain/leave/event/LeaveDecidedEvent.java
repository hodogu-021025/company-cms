package com.company.cms.domain.leave.event;

import java.time.LocalDate;

// 휴가 신청이 승인·반려됐을 때 발행한다. STAR Bot 이 신청자에게 진행 상태를 알리고,
// 팀장 1차 승인이면 관리자에게 최종 승인 차례임을 알린다.
//  teamLeadSkipped: 팀장·관리자 본인 신청이라 팀장 단계가 없었는지. teamLeadName: 1차 승인한 팀장(없으면 null)
public record LeaveDecidedEvent(Long leaveId, Long requesterId, String requesterName, String department,
                                String typeLabel, LocalDate startDate, LocalDate endDate, String days, String reason,
                                String deciderName, boolean deciderIsAdmin, boolean approved, boolean finalDecision, String note,
                                boolean teamLeadSkipped, String teamLeadName) {
}
