package com.company.cms.domain.approval.repository;

import com.company.cms.domain.approval.entity.ApprovalAttachment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ApprovalAttachmentRepository extends JpaRepository<ApprovalAttachment, Long> {

    List<ApprovalAttachment> findByDocumentIdOrderByIdAsc(Long documentId);

    long countByDocumentId(Long documentId);
}
