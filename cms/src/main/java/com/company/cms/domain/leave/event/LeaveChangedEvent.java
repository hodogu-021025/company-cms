package com.company.cms.domain.leave.event;

// 휴가를 새로 신청했거나 취소했을 때 LeaveService 가 발행한다 (승인·반려는 LeaveDecidedEvent).
// 알림 카드를 함께 보는 사람(신청자, 같은 부서 팀장, 관리자)에게 실시간 신호를 보내는 데 쓴다.
public record LeaveChangedEvent(Long requesterId, String department) {
}
