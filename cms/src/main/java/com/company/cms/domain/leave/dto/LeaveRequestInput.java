package com.company.cms.domain.leave.dto;

import com.company.cms.domain.leave.entity.LeaveRequest;
import com.company.cms.domain.leave.entity.LeaveType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record LeaveRequestInput(
        @NotNull(message = "휴가 종류를 골라주세요.") LeaveType type,
        @NotNull(message = "시작일을 입력해주세요.") LocalDate startDate,
        // 반차는 비워도 된다 (시작일과 같은 날)
        LocalDate endDate,
        @NotBlank(message = "사유를 적어주세요.")
        @Size(max = LeaveRequest.MAX_REASON, message = "사유는 500자 이내여야 합니다.") String reason
) {
}
