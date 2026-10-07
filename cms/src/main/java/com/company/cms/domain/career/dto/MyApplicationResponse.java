package com.company.cms.domain.career.dto;

import com.company.cms.domain.career.entity.ApplicationStatus;
import com.company.cms.domain.career.entity.CareerApplication;

import java.time.LocalDate;
import java.time.LocalDateTime;

// 지원현황(내 지원서) 한 줄. 이력서 파일은 관리자만 받을 수 있으므로 이름만 준다
public record MyApplicationResponse(
        Long id,
        String postingGroup,
        String postingId,
        String postingTitle,
        // 공고 마감일 = 적성검사 응시 기한 (null = 상시)
        LocalDate postingDeadline,
        String originalFilename,
        ApplicationStatus status,
        LocalDateTime createdAt
) {
    // 합격·불합격은 결과 안내 메일을 보낸 뒤에야 지원자에게 보인다. 그 전에는 "접수"(검토 중)로 보여 준다
    // (예전에는 관리자가 고르는 즉시 보여, 메일을 보내기 전이나 잘못 누른 결과도 지원자가 먼저 봤다)
    public static MyApplicationResponse from(CareerApplication a) {
        ApplicationStatus shown = a.getStatus();
        if ((shown == ApplicationStatus.ACCEPTED || shown == ApplicationStatus.REJECTED)
                && a.getResultMailStatus() != com.company.cms.domain.career.entity.ResultMailStatus.SENT) {
            shown = ApplicationStatus.RECEIVED;
        }
        return new MyApplicationResponse(a.getId(), a.getPostingGroup(), a.getPostingId(), a.getPostingTitle(), a.getPostingDeadline(),
                a.getOriginalFilename(), shown, a.getCreatedAt());
    }
}
