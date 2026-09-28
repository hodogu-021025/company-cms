package com.company.cms.domain.career.repository;

import com.company.cms.domain.career.entity.AptitudeQuestion;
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

    // 검사 관리 목록 (비활성 포함). 관리자는 전부, 팀장은 자기 직군만
    List<AptitudeQuestion> findAllByOrderBySortOrderAscIdAsc();

    List<AptitudeQuestion> findAllByPostingGroupIsNullOrderBySortOrderAscIdAsc();

    List<AptitudeQuestion> findAllByPostingGroupOrderBySortOrderAscIdAsc(String postingGroup);

    // 세부 필터: 직군 공통만 / 특정 공고만
    List<AptitudeQuestion> findAllByPostingGroupAndPostingIdIsNullOrderBySortOrderAscIdAsc(String postingGroup);

    List<AptitudeQuestion> findAllByPostingGroupAndPostingIdOrderBySortOrderAscIdAsc(String postingGroup, String postingId);

    List<AptitudeQuestion> findAllByPostingGroupInOrderBySortOrderAscIdAsc(Collection<String> postingGroups);
}
