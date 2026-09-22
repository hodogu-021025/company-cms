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

    // 내 지원서: 계정으로 연결된 것 + (연결이 없는 옛 지원서는) 이메일이 같은 것
    @Query("""
        SELECT a FROM CareerApplication a
        WHERE a.applicantUser.id = :userId OR (a.applicantUser IS NULL AND a.applicantEmail = :email)
        ORDER BY a.createdAt DESC
        """)
    List<CareerApplication> findMine(@Param("userId") Long userId, @Param("email") String email);
}
