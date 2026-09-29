package com.company.cms.domain.attendance.event;

import java.time.LocalDate;
import java.time.LocalDateTime;

// 근태 정정 요청이 승인·반려됐을 때 AttendanceCorrectionService 가 결정 트랜잭션 안에서 발행한다.
// STAR Bot 이 요청한 사람에게 결과를 보낸다 (messenger.CorrectionNotificationListener)
public record CorrectionDecidedEvent(Long requesterId, LocalDate workDate, LocalDateTime clockIn, LocalDateTime clockOut,
                                     LocalDateTime overtimeEnd, boolean approved, String deciderName, String note) {
}
