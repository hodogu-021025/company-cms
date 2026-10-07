package com.company.cms.domain.career.repository;

import com.company.cms.domain.career.entity.AptitudeQuestion;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface AptitudeQuestionRepository extends JpaRepository<AptitudeQuestion, Long> {

    // 이 공고 지원자가 받는 문항: 모든 직군 공통 + 이 직군 공통 + 이 공고 것 중 활성
    @Query("""
        SELECT q FROM AptitudeQuestion q
        WHERE q.active = true
          AND (q.postingGroup IS NULL OR (q.postingGroup = :group AND (q.postingId IS NULL OR q.postingId = :postingId)))
        ORDER BY q.sortOrder, q.id
        """)
    List<AptitudeQuestion> findActiveForPosting(@Param("group") String group, @Param("postingId") String postingId);

    // 문제 관리 목록 (비활성 포함), 한 페이지씩. 전체는 JpaRepository.findAll(Pageable). 관리자는 전부, 팀장은 자기 직군만
    Page<AptitudeQuestion> findAllByPostingGroupIsNull(Pageable pageable);

    Page<AptitudeQuestion> findAllByPostingGroup(String postingGroup, Pageable pageable);

    // 세부 필터: 직군 공통만 / 특정 공고만
    Page<AptitudeQuestion> findAllByPostingGroupAndPostingIdIsNull(String postingGroup, Pageable pageable);

    Page<AptitudeQuestion> findAllByPostingGroupAndPostingId(String postingGroup, String postingId, Pageable pageable);

    Page<AptitudeQuestion> findAllByPostingGroupIn(Collection<String> postingGroups, Pageable pageable);

    // 공고를 지우기 전에: 이 공고에만 출제하는 문항 수
    long countByPostingGroupAndPostingId(String postingGroup, String postingId);

    // 출제한 문항에 표시한다 (그 뒤로는 보기·정답을 고칠 수 없다)
    @org.springframework.data.jpa.repository.Modifying(flushAutomatically = true)
    @Query("UPDATE AptitudeQuestion q SET q.served = true, q.version = q.version + 1 WHERE q.id IN :ids AND q.served = false")
    int markServed(@Param("ids") Collection<Long> ids);

    // 공고 관리 목록의 공고별 활성 문항 수: 모든 직군 공통 + 직군 공통 + 공고 전용
    long countByPostingGroupIsNullAndActiveTrue();

    @Query("SELECT q.postingGroup, COUNT(q) FROM AptitudeQuestion q WHERE q.active = true AND q.postingId IS NULL AND q.postingGroup IN :groups GROUP BY q.postingGroup")
    List<Object[]> countGroupCommon(@Param("groups") Collection<String> groups);

    @Query("SELECT q.postingGroup, q.postingId, COUNT(q) FROM AptitudeQuestion q WHERE q.active = true AND q.postingId IS NOT NULL AND q.postingGroup IN :groups GROUP BY q.postingGroup, q.postingId")
    List<Object[]> countPerPosting(@Param("groups") Collection<String> groups);
}
