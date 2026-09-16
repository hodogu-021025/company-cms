package com.company.cms.domain.leave.dto;

import com.company.cms.domain.leave.entity.LeaveRequest;
import com.company.cms.domain.leave.entity.LeaveStatus;
import com.company.cms.domain.leave.entity.LeaveType;

import java.time.LocalDate;

// 일정표 달력에 얹는 휴가 한 건. 사유는 담지 않는다 (같은 부서 사람에게도 보이므로 이름과 종류까지만).
// 관리자는 다른 부서 휴가까지 보므로 부서도 함께 담는다 (이름만으로는 누구인지 헷갈린다).
public record LeaveCalendarEntry(Long id, Long userId, String userName, String department, LeaveType type, LeaveStatus status,
                                 LocalDate startDate, LocalDate endDate, boolean mine) {

    public static LeaveCalendarEntry of(LeaveRequest leave, Long meId) {
        return new LeaveCalendarEntry(
                leave.getId(),
                leave.getUser().getId(),
                leave.getUser().getFullName(),
                leave.getUser().getDepartment(),
                leave.getType(),
                leave.getStatus(),
                leave.getStartDate(),
                leave.getEndDate(),
                leave.getUser().getId().equals(meId));
    }
}
