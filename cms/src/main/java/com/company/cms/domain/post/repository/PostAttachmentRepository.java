package com.company.cms.domain.post.repository;

import com.company.cms.domain.post.entity.PostAttachment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PostAttachmentRepository extends JpaRepository<PostAttachment, Long> {

    // 글 하나에 달린 첨부 수 (글당 상한 확인)
    long countByPostId(Long postId);
}
