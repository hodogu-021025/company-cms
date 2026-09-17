package com.company.cms.domain.user.repository;

import com.company.cms.domain.user.entity.EmailVerification;
import com.company.cms.domain.user.entity.VerificationPurpose;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;

public interface EmailVerificationRepository extends JpaRepository<EmailVerification, Long> {

    Optional<EmailVerification> findByEmailAndPurpose(String email, VerificationPurpose purpose);

    // 코드도 인증 토큰도 만료된 지 한참 된 행을 지운다 (가입까지 간 행은 그때 이미 지워진다)
    @Modifying
    @Query("DELETE FROM EmailVerification v WHERE v.expiresAt < :before AND (v.verifiedUntil IS NULL OR v.verifiedUntil < :before)")
    int deleteStale(@Param("before") LocalDateTime before);
}
