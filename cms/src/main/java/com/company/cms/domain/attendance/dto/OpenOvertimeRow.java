package com.company.cms.domain.attendance.dto;

import java.time.LocalDate;

// 자정에 자동으로 끝낼 초과 근무 한 건 (누구의 어느 날). 끝낸 뒤 그 사람에게 알림을 남기는 데 쓴다
public record OpenOvertimeRow(Long userId, LocalDate workDate) {
}
