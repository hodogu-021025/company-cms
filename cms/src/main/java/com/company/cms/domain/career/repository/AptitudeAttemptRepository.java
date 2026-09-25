package com.company.cms.domain.career.repository;

import com.company.cms.domain.career.entity.AptitudeAttempt;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface AptitudeAttemptRepository extends JpaRepository<AptitudeAttempt, Long> {

    Optional<AptitudeAttempt> findByApplicationId(Long applicationId);

    // 관리자 목록에 붙일 응시 결과 (한 번에)
    List<AptitudeAttempt> findAllByApplicationIdIn(Collection<Long> applicationIds);

    // 시간이 지났는데 제출하지 않은 응시 (정리 작업)
    @Query("SELECT a FROM AptitudeAttempt a JOIN FETCH a.application WHERE a.passed IS NULL AND a.expiresAt < :before")
    List<AptitudeAttempt> findUnfinishedExpiredBefore(@Param("before") LocalDateTime before);
}
