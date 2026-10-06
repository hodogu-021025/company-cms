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

    // 시간이 지났는데 제출하지 않은 응시 (정리 작업). 제출·화면 조회와 겹쳐 두 번 채점하지 않게 잠그고 읽는다
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM AptitudeAttempt a JOIN FETCH a.application WHERE a.passed IS NULL AND a.expiresAt < :before")
    List<AptitudeAttempt> findUnfinishedExpiredBefore(@Param("before") LocalDateTime before);

    // 채점하기 전에 응시 행을 잠그고 읽는다. 같은 응시를 동시에 두 번 제출해도 한 번만 채점·메일이 나간다
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM AptitudeAttempt a WHERE a.application.id = :applicationId")
    Optional<AptitudeAttempt> findForUpdate(@Param("applicationId") Long applicationId);
}
