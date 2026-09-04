package com.company.cms.domain.post.repository;

import com.company.cms.domain.post.entity.PostAttachment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PostAttachmentRepository extends JpaRepository<PostAttachment, Long> {

    List<PostAttachment> findByPostId(Long postId);

    boolean existsByPostId(Long postId);
}
