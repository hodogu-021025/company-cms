package com.company.cms.domain.audit;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AdminAuditLogRepository extends JpaRepository<AdminAuditLog, Long> {

    // 최신이 먼저
    Page<AdminAuditLog> findAllByOrderByIdDesc(Pageable pageable);
}
