package com.company.cms.domain.schedule.dto;

import com.company.cms.domain.schedule.entity.Schedule;
import com.company.cms.domain.schedule.entity.ScheduleType;

import java.time.LocalDate;

public record ScheduleResponse(
        Long id,
        LocalDate date,
        int startHour,
        int endHour,
        ScheduleType type,
        String title,
        String description,
        Long ownerId,
        String ownerName,
        // 요청자가 수정·삭제할 수 있는지 (작성자 본인 또는 관리자)
        boolean editable
) {
    public static ScheduleResponse from(Schedule schedule, Long requesterId, boolean isAdmin) {
        return new ScheduleResponse(
                schedule.getId(), schedule.getDate(), schedule.getStartHour(), schedule.getEndHour(), schedule.getType(),
                schedule.getTitle(), schedule.getDescription(),
                schedule.getOwner().getId(), schedule.getOwner().getFullName(),
                isAdmin || schedule.isOwnedBy(requesterId));
    }
}
