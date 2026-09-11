package com.company.cms.domain.inquiry.repository;

import com.company.cms.domain.inquiry.entity.InquiryAnswer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface InquiryAnswerRepository extends JpaRepository<InquiryAnswer, Long> {

    List<InquiryAnswer> findByInquiryIdOrderByAnsweredAtAsc(Long inquiryId);

    // 계정 삭제 가능 여부 판단용: 답변 작성자로 남아 있으면 삭제할 수 없다 (inquiry_answers.author_id NOT NULL)
    @Query("SELECT COUNT(a) > 0 FROM InquiryAnswer a WHERE a.author.id = :userId")
    boolean existsByAuthorId(@Param("userId") Long userId);
}
