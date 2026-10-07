package com.company.cms.domain.user.repository;

import com.company.cms.domain.user.entity.EmailVerification;
import com.company.cms.domain.user.entity.VerificationPurpose;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;

public interface EmailVerificationRepository extends JpaRepository<EmailVerification, Long> {

    Optional<EmailVerification> findByEmailAndPurpose(String email, VerificationPurpose purpose);

    // 코드 확인·토큰 소비용: 행을 잠그고 읽는다. 같은 코드 확인이 동시에 여러 개 와도 틀린 횟수를 하나씩 차례로 세고
    // (잠그지 않으면 동시에 보낸 요청들이 같은 횟수를 읽어 5번 제한을 넘겨 맞혀 볼 수 있었다), 토큰도 한 번만 쓰인다
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT v FROM EmailVerification v WHERE v.email = :email AND v.purpose = :purpose")
    Optional<EmailVerification> findForUpdate(@Param("email") String email, @Param("purpose") VerificationPurpose purpose);

    // 코드도 인증 토큰도 만료된 지 한참 된 행을 지운다 (가입까지 간 행은 그때 이미 지워진다)
    @Modifying
    @Query("DELETE FROM EmailVerification v WHERE v.expiresAt < :before AND (v.verifiedUntil IS NULL OR v.verifiedUntil < :before)")
    int deleteStale(@Param("before") LocalDateTime before);
}
