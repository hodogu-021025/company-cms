package com.company.cms.domain.approval.repository;

import com.company.cms.domain.approval.entity.ApprovalHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ApprovalHistoryRepository extends JpaRepository<ApprovalHistory, Long> {

    List<ApprovalHistory> findByDocumentIdOrderByIdAsc(Long documentId);
}
