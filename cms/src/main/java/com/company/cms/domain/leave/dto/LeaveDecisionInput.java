package com.company.cms.domain.leave.dto;

import com.company.cms.domain.leave.entity.LeaveRequest;
import jakarta.validation.constraints.Size;

// 승인·반려 메모. 반려는 서비스에서 메모를 필수로 본다
public record LeaveDecisionInput(
        @Size(max = LeaveRequest.MAX_NOTE, message = "메모는 200자 이내여야 합니다.") String note
) {
}
