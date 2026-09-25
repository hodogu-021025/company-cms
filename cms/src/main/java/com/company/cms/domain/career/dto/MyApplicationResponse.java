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
    public static MyApplicationResponse from(CareerApplication a) {
        return new MyApplicationResponse(a.getId(), a.getPostingGroup(), a.getPostingId(), a.getPostingTitle(), a.getPostingDeadline(),
                a.getOriginalFilename(), a.getStatus(), a.getCreatedAt());
    }
}
