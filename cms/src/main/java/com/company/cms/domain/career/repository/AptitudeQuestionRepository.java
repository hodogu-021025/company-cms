package com.company.cms.domain.career.repository;

import com.company.cms.domain.career.entity.AptitudeQuestion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface AptitudeQuestionRepository extends JpaRepository<AptitudeQuestion, Long> {

    // 이 직군 지원자가 받는 문항: 공통 + 이 직군 것 중 활성
    @Query("""
        SELECT q FROM AptitudeQuestion q
        WHERE q.active = true AND (q.postingGroup IS NULL OR q.postingGroup = :group)
        ORDER BY q.sortOrder, q.id
        """)
    List<AptitudeQuestion> findActiveForGroup(@Param("group") String group);
}
