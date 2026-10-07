package com.company.cms.domain.career.dto;

import com.company.cms.domain.career.entity.ApplicationStatus;
import com.company.cms.domain.career.entity.AptitudeAttempt;
import com.company.cms.domain.career.entity.CareerApplication;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;

// 관리자 목록·상세용. 이력서는 다운로드 주소(관리자만 열 수 있다)로 준다.
// test 는 적성검사 응시 결과 (응시하지 않았으면 null): 필수 맞힌 수, 가산점, 제출 시각, 걸린 시간(초), 불합격 사유
public record CareerApplicationResponse(
        Long id,
        String postingGroup,
        String postingId,
        String postingTitle,
        LocalDate postingDeadline,
        String applicantName,
        String applicantEmail,
        String applicantPhone,
        String message,
        String originalFilename,
        long fileSize,
        String contentType,
        // 보관 기간이 지나 이력서를 지웠으면 null (resumePurgedAt 에 지운 시각)
        String downloadUrl,
        LocalDateTime resumePurgedAt,
        ApplicationStatus status,
        // 결과 안내 메일을 보낸 시각 (없으면 null)
        LocalDateTime notifiedAt,
        // 결과 안내 메일의 발송 상태 (PENDING 보내는 중 / SENT 보냄 / FAILED 실패, 보내지 않았으면 null)
        com.company.cms.domain.career.entity.ResultMailStatus resultMailStatus,
        // 지원자가 탈퇴해 개인정보를 지웠는지 (메일을 보낼 수 없다)
        boolean withdrawn,
        LocalDateTime createdAt,
        TestResult test
) {
    public record TestResult(int requiredCorrect, int requiredTotal, int bonusScore, int bonusTotal,
                             LocalDateTime submittedAt, Long seconds, String failReason) {
        static TestResult from(AptitudeAttempt a) {
            Long seconds = a.getSubmittedAt() == null ? null : Duration.between(a.getStartedAt(), a.getSubmittedAt()).toSeconds();
            return new TestResult(a.getRequiredCorrect(), a.getRequiredTotal(), a.getBonusScore(), a.getBonusTotal(),
                    a.getSubmittedAt(), seconds, a.getFailReason());
        }
    }

    public static CareerApplicationResponse from(CareerApplication a, AptitudeAttempt attempt) {
        return new CareerApplicationResponse(
                a.getId(), a.getPostingGroup(), a.getPostingId(), a.getPostingTitle(), a.getPostingDeadline(),
                a.getApplicantName(), a.getApplicantEmail(), a.getApplicantPhone(), a.getMessage(),
                a.getOriginalFilename(), a.getFileSize(), com.company.cms.common.storage.AttachmentPolicy.contentTypeOf(a.getOriginalFilename()),
                a.hasResume() ? "/api/intranet/careers/applications/" + a.getId() + "/download" : null,
                a.getResumePurgedAt(),
                a.getStatus(), a.getNotifiedAt(), a.getResultMailStatus(), a.isWithdrawn(), a.getCreatedAt(),
                attempt == null || !attempt.isFinished() ? null : TestResult.from(attempt));
    }
}
