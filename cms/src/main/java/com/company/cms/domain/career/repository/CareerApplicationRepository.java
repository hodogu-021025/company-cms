package com.company.cms.domain.career.repository;

import com.company.cms.domain.career.entity.ApplicationStatus;
import com.company.cms.domain.career.entity.CareerApplication;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CareerApplicationRepository extends JpaRepository<CareerApplication, Long> {

    List<CareerApplication> findAllByOrderByCreatedAtDesc();

    List<CareerApplication> findAllByStatusOrderByCreatedAtDesc(ApplicationStatus status);
}
