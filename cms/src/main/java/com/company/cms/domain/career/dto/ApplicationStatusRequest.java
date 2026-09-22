package com.company.cms.domain.career.dto;

import com.company.cms.domain.career.entity.ApplicationStatus;
import jakarta.validation.constraints.NotNull;

// sendMail: 합격/불합격일 때 지원자에게 결과 안내 메일을 보낼지 (관리자가 확인창에서 고른다). 다른 상태에서는 무시된다
public record ApplicationStatusRequest(@NotNull(message = "상태를 골라주세요.") ApplicationStatus status, boolean sendMail) {
}
