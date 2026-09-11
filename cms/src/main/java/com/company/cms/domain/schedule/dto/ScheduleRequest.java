package com.company.cms.domain.schedule.dto;

import com.company.cms.domain.schedule.entity.ScheduleType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record ScheduleRequest(
        @NotNull(message = "날짜를 입력해주세요.") LocalDate date,
        @NotNull(message = "시작 시간을 입력해주세요.")
        @Min(value = 0, message = "시작 시간은 0시 이상이어야 합니다.")
        @Max(value = 23, message = "시작 시간은 23시 이하여야 합니다.") Integer startHour,
        @NotNull(message = "종료 시간을 입력해주세요.")
        @Min(value = 1, message = "종료 시간은 1시 이상이어야 합니다.")
        @Max(value = 24, message = "종료 시간은 24시 이하여야 합니다.") Integer endHour,
        @NotNull(message = "일정 종류를 선택해주세요.") ScheduleType type,
        @NotBlank(message = "제목을 입력해주세요.") @Size(max = 100, message = "제목은 100자 이내여야 합니다.") String title,
        @Size(max = 2000, message = "내용은 2000자 이내여야 합니다.") String description
) {
}
