package com.company.cms.domain.career.dto;

import com.company.cms.domain.career.entity.ApplicationStatus;
import com.company.cms.domain.career.entity.CareerApplication;

import java.time.LocalDateTime;

// 관리자 목록·상세용. 이력서는 다운로드 주소(관리자만 열 수 있다)로 준다
public record CareerApplicationResponse(
        Long id,
        String postingGroup,
        String postingId,
        String postingTitle,
        String applicantName,
        String applicantEmail,
        String applicantPhone,
        String message,
        String originalFilename,
        long fileSize,
        String contentType,
        String downloadUrl,
        ApplicationStatus status,
        // 결과 안내 메일을 보낸 시각 (없으면 null)
        LocalDateTime notifiedAt,
        LocalDateTime createdAt
) {
    public static CareerApplicationResponse from(CareerApplication a) {
        return new CareerApplicationResponse(
                a.getId(), a.getPostingGroup(), a.getPostingId(), a.getPostingTitle(),
                a.getApplicantName(), a.getApplicantEmail(), a.getApplicantPhone(), a.getMessage(),
                a.getOriginalFilename(), a.getFileSize(), a.getContentType(),
                "/api/admin/careers/applications/" + a.getId() + "/download",
                a.getStatus(), a.getNotifiedAt(), a.getCreatedAt());
    }
}
