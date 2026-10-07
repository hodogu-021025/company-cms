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
import jakarta.persistence.Version;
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

    // 결과 안내 메일을 실제로 보낸 시각 (resultMailStatus 가 SENT 일 때). 안 보냈으면 null
    @Column(name = "notified_at")
    private LocalDateTime notifiedAt;

    // 결과 안내 메일의 발송 상태 (보내는 중·보냄·실패). 결과(상태)가 바뀌면 지운다 — 바뀐 결과로 다시 안내할 수 있게
    @Enumerated(EnumType.STRING)
    @Column(name = "result_mail_status", length = 10)
    private ResultMailStatus resultMailStatus;

    // 결과(합격·불합격·적성검사 탈락)가 정해진 시각. 이력서 보관 기간을 이때부터 센다 (V53). 결과가 다시 열리면 null
    @Column(name = "decided_at")
    private LocalDateTime decidedAt;

    // 보관 기간이 지나 이력서 파일을 지운 시각 (지원 기록은 남는다)
    @Column(name = "resume_purged_at")
    private LocalDateTime resumePurgedAt;

    // 지원자가 탈퇴해 이름·연락처·메시지·이력서를 지운 시각 (지원 기록과 결과는 남는다). 이 뒤로는 메일을 보내지 않는다
    @Column(name = "withdrawn_at")
    private LocalDateTime withdrawnAt;

    // 동시 수정 방지: 상태 변경과 새벽의 이력서 정리처럼 같은 지원서를 동시에 고치면 뒤에 저장하는 쪽이 409 를 받는다
    // (예전에는 뒤쪽이 앞쪽의 변경을 통째로 덮어써, 지운 이력서 위치가 되살아나기도 했다)
    @Version
    @Column(name = "version", nullable = false)
    private long version;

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

    // 상태를 바꾼다. 같은 상태면 아무것도 하지 않는다 (예전에는 "나중에 메일 보내기"로 같은 상태를 다시 넣을 때마다
    // 결정 시각이 새로 찍혀 이력서 보관 기간이 처음부터 다시 셌다). 바뀌었으면 true
    public boolean changeStatus(ApplicationStatus status, LocalDateTime now) {
        if (this.status == status) return false;
        this.status = status;
        this.decidedAt = status.isDecided() ? now : null;
        // 지난 결과로 보낸 안내 메일은 새 결과와 맞지 않는다: 발송 기록을 지워 바뀐 결과를 다시 안내할 수 있게 한다
        this.resultMailStatus = null;
        this.notifiedAt = null;
        return true;
    }

    // 결과 안내 메일을 보내기 시작한다 (결과는 CareerApplicationRepository.recordResultMail 이 적는다)
    public void resultMailPending() {
        this.resultMailStatus = ResultMailStatus.PENDING;
        this.notifiedAt = null;
    }

    public boolean isWithdrawn() {
        return withdrawnAt != null;
    }

    // 지원자 탈퇴: 이름·연락처·메시지를 지우고 이력서 위치를 비운다 (파일은 서비스가 저장소에서 지운다)
    public void anonymize(LocalDateTime at) {
        this.applicantName = "탈퇴한 지원자";
        this.applicantEmail = "";
        this.applicantPhone = "";
        this.message = null;
        if (this.storedUrl != null) {
            this.storedUrl = null;
            this.resumePurgedAt = at;
        }
        this.withdrawnAt = at;
        // 계정 연결도 끊는다 (계정이 곧 지워진다. DB 의 ON DELETE SET NULL 과 같은 결과)
        this.applicantUser = null;
    }

    public boolean hasResume() {
        return storedUrl != null;
    }

    // 보관 기간이 지나 이력서 파일을 지웠다 (파일 자체는 서비스가 저장소에서 지운다)
    public void purgeResume(LocalDateTime at) {
        this.storedUrl = null;
        this.resumePurgedAt = at;
    }

}
