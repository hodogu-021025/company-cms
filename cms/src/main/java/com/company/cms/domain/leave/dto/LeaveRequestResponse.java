package com.company.cms.domain.leave.dto;

import com.company.cms.domain.leave.entity.LeaveRequest;
import com.company.cms.domain.leave.entity.LeaveStatus;
import com.company.cms.domain.leave.entity.LeaveStep;
import com.company.cms.domain.leave.entity.LeaveType;
import com.company.cms.domain.user.entity.User;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record LeaveRequestResponse(
        Long id,
        Long requesterId,
        String requesterName,
        String department,
        LeaveType type,
        LocalDate startDate,
        LocalDate endDate,
        BigDecimal days,
        String reason,
        LeaveStatus status,
        LeaveStep step,
        String teamLeadName,
        LocalDateTime teamLeadDecidedAt,
        String teamLeadNote,
        String adminName,
        LocalDateTime adminDecidedAt,
        String adminNote,
        LocalDateTime createdAt,
        // 신청자가 지금 취소할 수 있는지 (진행 중이거나, 승인됐지만 아직 시작 전)
        boolean cancelable
) {
    public static LeaveRequestResponse from(LeaveRequest l, LocalDate today) {
        User u = l.getUser();
        boolean cancelable = l.isPending() || (l.getStatus() == LeaveStatus.APPROVED && l.getStartDate().isAfter(today));
        return new LeaveRequestResponse(
                l.getId(), u.getId(), u.getFullName(), u.getDepartment(),
                l.getType(), l.getStartDate(), l.getEndDate(), l.getDays(), l.getReason(),
                l.getStatus(), l.getStep(),
                nameOf(l.getTeamLead()), l.getTeamLeadDecidedAt(), l.getTeamLeadNote(),
                nameOf(l.getAdmin()), l.getAdminDecidedAt(), l.getAdminNote(),
                l.getCreatedAt(), cancelable);
    }

    private static String nameOf(User user) {
        return user == null ? null : user.getFullName();
    }
}
