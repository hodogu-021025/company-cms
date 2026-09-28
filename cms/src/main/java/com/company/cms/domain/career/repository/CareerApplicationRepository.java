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

    // 팀장용: 자기 부서가 맡은 직군의 지원서만
    List<CareerApplication> findAllByPostingGroupInAndStatusNotInOrderByCreatedAtDesc(java.util.Collection<String> groups, java.util.Collection<ApplicationStatus> excluded);

    List<CareerApplication> findAllByPostingGroupInAndStatusOrderByCreatedAtDesc(java.util.Collection<String> groups, ApplicationStatus status);

    // 같은 공고·같은 채용 기간(게시일)에 이미 낸 지원서가 있는지 (재지원은 다음 채용 기간에)
    boolean existsByApplicantUserIdAndPostingGroupAndPostingIdAndPostingPostedOn(Long userId, String postingGroup, String postingId, java.time.LocalDate postedOn);

    // 공고 마감이 지났는데 적성검사를 시작하지도 않은 지원서 (정리 작업)
    @Query("SELECT a FROM CareerApplication a WHERE a.status = com.company.cms.domain.career.entity.ApplicationStatus.TEST_IN_PROGRESS AND a.postingDeadline < :today "
            + "AND NOT EXISTS (SELECT 1 FROM AptitudeAttempt t WHERE t.application = a)")
    List<CareerApplication> findUntakenPastDeadline(@Param("today") java.time.LocalDate today);

    // 내 지원서: 계정으로 연결된 것 + (연결이 없는 옛 지원서는) 이메일이 같은 것
    @Query("""
        SELECT a FROM CareerApplication a
        WHERE a.applicantUser.id = :userId OR (a.applicantUser IS NULL AND a.applicantEmail = :email)
        ORDER BY a.createdAt DESC
        """)
    List<CareerApplication> findMine(@Param("userId") Long userId, @Param("email") String email);
}
