package com.company.cms.domain.inquiry.repository;

import com.company.cms.domain.inquiry.entity.InquiryAttachment;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InquiryAttachmentRepository extends JpaRepository<InquiryAttachment, Long> {
}
