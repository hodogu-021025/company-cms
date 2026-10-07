package com.company.cms.domain.career.repository;

import com.company.cms.domain.career.entity.ApplicationStatus;
import com.company.cms.domain.career.entity.CareerApplication;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface CareerApplicationRepository extends JpaRepository<CareerApplication, Long> {

    List<CareerApplication> findAllByOrderByCreatedAtDesc();

    List<CareerApplication> findAllByStatusOrderByCreatedAtDesc(ApplicationStatus status);

    // 관리자 기본 목록: 적성검사 단계(대기·불합격)를 뺀 지원서
    List<CareerApplication> findAllByStatusNotInOrderByCreatedAtDesc(java.util.Collection<ApplicationStatus> excluded);

    // 채용 관리 목록: 한 페이지씩 (정렬은 Pageable 로 최신순). 관리자는 전체, 팀장은 자기 부서가 맡은 직군만
    org.springframework.data.domain.Page<CareerApplication> findAllByStatusNotIn(java.util.Collection<ApplicationStatus> excluded, org.springframework.data.domain.Pageable pageable);

    org.springframework.data.domain.Page<CareerApplication> findAllByStatus(ApplicationStatus status, org.springframework.data.domain.Pageable pageable);

    org.springframework.data.domain.Page<CareerApplication> findAllByPostingGroupInAndStatusNotIn(java.util.Collection<String> groups, java.util.Collection<ApplicationStatus> excluded, org.springframework.data.domain.Pageable pageable);

    org.springframework.data.domain.Page<CareerApplication> findAllByPostingGroupInAndStatus(java.util.Collection<String> groups, ApplicationStatus status, org.springframework.data.domain.Pageable pageable);

    // 알림 카드: 검토 대기 건수와 가장 최근 한 건
    long countByStatus(ApplicationStatus status);

    long countByPostingGroupInAndStatus(java.util.Collection<String> groups, ApplicationStatus status);

    java.util.Optional<CareerApplication> findFirstByStatusOrderByCreatedAtDesc(ApplicationStatus status);

    java.util.Optional<CareerApplication> findFirstByPostingGroupInAndStatusOrderByCreatedAtDesc(java.util.Collection<String> groups, ApplicationStatus status);

    // 같은 공고·같은 채용 기간(게시일)에 이미 낸 지원서가 있는지 (재지원은 다음 채용 기간에)
    boolean existsByApplicantUserIdAndPostingGroupAndPostingIdAndPostingPostedOn(Long userId, String postingGroup, String postingId, java.time.LocalDate postedOn);

    // 공고 마감이 지났는데 적성검사를 시작하지도 않은 지원서 (정리 작업)
    @Query("SELECT a FROM CareerApplication a WHERE a.status = com.company.cms.domain.career.entity.ApplicationStatus.TEST_IN_PROGRESS AND a.postingDeadline < :today "
            + "AND NOT EXISTS (SELECT 1 FROM AptitudeAttempt t WHERE t.application = a)")
    List<CareerApplication> findUntakenPastDeadline(@Param("today") java.time.LocalDate today);

    // 이력서 보관 기간이 지난 지원서 (결과가 정해진 지 오래됐고 아직 파일이 남은 것)
    @Query("SELECT a FROM CareerApplication a WHERE a.status IN :statuses AND a.decidedAt < :before AND a.storedUrl IS NOT NULL")
    List<CareerApplication> findResumesToPurge(@Param("statuses") java.util.Collection<com.company.cms.domain.career.entity.ApplicationStatus> statuses,
                                               @Param("before") java.time.LocalDateTime before);

    // 내 지원서: 계정으로 연결된 것 + (연결이 없는 옛 지원서는) 이메일이 같은 것.
    // 탈퇴로 지운 지원서는 뺀다 (같은 이메일로 다시 가입한 사람에게 이전 계정의 지원서가 보이지 않게)
    @Query("""
        SELECT a FROM CareerApplication a
        WHERE a.applicantUser.id = :userId OR (a.applicantUser IS NULL AND a.withdrawnAt IS NULL AND a.applicantEmail = :email)
        ORDER BY a.createdAt DESC
        """)
    List<CareerApplication> findMine(@Param("userId") Long userId, @Param("email") String email);

    // 탈퇴하는 회원의 지원서 (개인정보를 지운다)
    List<CareerApplication> findAllByApplicantUserId(Long userId);

    // 결과 안내 메일을 보낸 결과를 적는다. 보내는 사이 결과가 바뀌었거나(다른 결과로 다시 보내야 한다) 이미 적혔으면 건드리지 않는다
    @org.springframework.data.jpa.repository.Modifying
    @Query("""
        UPDATE CareerApplication a SET a.resultMailStatus = :result, a.notifiedAt = :at, a.version = a.version + 1
        WHERE a.id = :id AND a.status = :status AND a.resultMailStatus = com.company.cms.domain.career.entity.ResultMailStatus.PENDING
        """)
    int recordResultMail(@Param("id") Long id, @Param("status") ApplicationStatus status,
                         @Param("result") com.company.cms.domain.career.entity.ResultMailStatus result, @Param("at") java.time.LocalDateTime at);

    // 공고 관리: 지원서가 들어온 공고와 그 채용 기간(게시일). 지원서가 있는 기간은 게시일을 바꾸지 못한다
    @Query("SELECT DISTINCT a.postingGroup, a.postingId, a.postingPostedOn FROM CareerApplication a WHERE a.postingGroup IN :groups")
    List<Object[]> findAppliedPeriods(@Param("groups") java.util.Collection<String> groups);

    boolean existsByPostingGroupAndPostingIdAndPostingPostedOn(String postingGroup, String postingId, java.time.LocalDate postedOn);
}
