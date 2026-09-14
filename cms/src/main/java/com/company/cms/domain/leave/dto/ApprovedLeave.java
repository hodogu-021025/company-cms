package com.company.cms.domain.leave.dto;

import com.company.cms.domain.leave.entity.LeaveRequest;
import com.company.cms.domain.leave.entity.LeaveType;

import java.time.LocalDate;

// 근태 월별 표에 얹는 승인된 휴가 구간
public record ApprovedLeave(Long id, LeaveType type, LocalDate startDate, LocalDate endDate) {
    public static ApprovedLeave from(LeaveRequest l) {
        return new ApprovedLeave(l.getId(), l.getType(), l.getStartDate(), l.getEndDate());
    }
}
