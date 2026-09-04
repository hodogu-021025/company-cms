package com.company.cms.domain.inquiry.repository;

import com.company.cms.domain.inquiry.entity.InquiryAnswer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InquiryAnswerRepository extends JpaRepository<InquiryAnswer, Long> {

    List<InquiryAnswer> findByInquiryIdOrderByAnsweredAtAsc(Long inquiryId);
}
