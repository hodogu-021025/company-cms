package com.company.cms.domain.career.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import com.company.cms.domain.user.entity.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;

// 채용 지원서 한 건. 이력서 파일은 FileStorageService 에 저장하고 여기에는 위치와 이름만 둔다
@Entity
@Table(name = "career_applications")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class CareerApplication extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "application_id")
    private Long id;

    @Column(name = "posting_group", length = 20, nullable = false)
    private String postingGroup;

    @Column(name = "posting_id", length = 80, nullable = false)
    private String postingId;

    @Column(name = "posting_title", length = 150, nullable = false)
    private String postingTitle;

    // 지원 당시 공고의 게시일과 마감일(null = 상시). 같은 공고라도 게시일이 다르면 다른 채용 기간이다 (V37).
    // 적성검사 응시 기한이 마감일이다. V37 이전 지원서는 비어 있다
    @Column(name = "posting_posted_on")
    private LocalDate postingPostedOn;

    @Column(name = "posting_deadline")
    private LocalDate postingDeadline;

    @Column(name = "applicant_name", length = 50, nullable = false)
    private String applicantName;

    @Column(name = "applicant_email", length = 100, nullable = false)
    private String applicantEmail;

    @Column(name = "applicant_phone", length = 20, nullable = false)
    private String applicantPhone;

    // 지원한 계정. 지원현황(내 지원서)은 이것으로 찾는다. 탈퇴하면 DB 가 NULL 로 만든다 (ON DELETE SET NULL)
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "applicant_user_id")
    private User applicantUser;

    @Column(name = "message", length = 2000)
    private String message;

    @Column(name = "original_filename", length = 255, nullable = false)
    private String originalFilename;

    // 보관 기간이 지나 이력서 파일을 지우면 null (resumePurgedAt 에 지운 시각)
    @Column(name = "stored_url", length = 500)
    private String storedUrl;

    @Column(name = "file_size", nullable = false)
    private long fileSize;

    @Column(name = "content_type", length = 100)
    private String contentType;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private ApplicationStatus status;

    // 결과 안내 메일을 보낸 시각 (관리자가 합격/불합격을 확정하며 보냈을 때). 안 보냈으면 null
    @Column(name = "notified_at")
    private LocalDateTime notifiedAt;

    // 결과(합격·불합격·적성검사 탈락)가 정해진 시각. 이력서 보관 기간을 이때부터 센다 (V53). 결과가 다시 열리면 null
    @Column(name = "decided_at")
    private LocalDateTime decidedAt;

    // 보관 기간이 지나 이력서 파일을 지운 시각 (지원 기록은 남는다)
    @Column(name = "resume_purged_at")
    private LocalDateTime resumePurgedAt;

    // 새 지원서는 적성검사 진행 중(TEST_IN_PROGRESS)으로 시작한다 (검사는 제출과 동시에 시작). 통과해야 접수(RECEIVED)가 된다
    public CareerApplication(String postingGroup, String postingId, String postingTitle, LocalDate postingPostedOn, LocalDate postingDeadline,
                             User applicantUser, String applicantName, String applicantEmail, String applicantPhone, String message,
                             String originalFilename, String storedUrl, long fileSize, String contentType) {
        this.postingGroup = postingGroup;
        this.postingId = postingId;
        this.postingTitle = postingTitle;
        this.postingPostedOn = postingPostedOn;
        this.postingDeadline = postingDeadline;
        this.applicantUser = applicantUser;
        this.applicantName = applicantName;
        this.applicantEmail = applicantEmail;
        this.applicantPhone = applicantPhone;
        this.message = message;
        this.originalFilename = originalFilename;
        this.storedUrl = storedUrl;
        this.fileSize = fileSize;
        this.contentType = contentType;
        this.status = ApplicationStatus.TEST_IN_PROGRESS;
    }

    public boolean isOwnedBy(Long userId) {
        return applicantUser != null && applicantUser.getId().equals(userId);
    }

    public void changeStatus(ApplicationStatus status) {
        this.status = status;
        this.decidedAt = status.isDecided() ? LocalDateTime.now() : null;
    }

    public boolean hasResume() {
        return storedUrl != null;
    }

    // 보관 기간이 지나 이력서 파일을 지웠다 (파일 자체는 서비스가 저장소에서 지운다)
    public void purgeResume(LocalDateTime at) {
        this.storedUrl = null;
        this.resumePurgedAt = at;
    }

    public void markNotified() {
        this.notifiedAt = LocalDateTime.now();
    }
}
