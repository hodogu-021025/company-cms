package com.company.cms.domain.post.repository;

import com.company.cms.domain.post.entity.PostComment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface PostCommentRepository extends JpaRepository<PostComment, Long> {

    // 글의 댓글 전부(답글 포함) 쓴 순서대로. 작성자를 함께 읽어 댓글마다 사용자를 다시 읽지 않는다 (쿼리 한 번)
    @Query("SELECT c FROM PostComment c JOIN FETCH c.author WHERE c.post.id = :postId ORDER BY c.id")
    List<PostComment> findAllByPostIdWithAuthor(@Param("postId") Long postId);
}
