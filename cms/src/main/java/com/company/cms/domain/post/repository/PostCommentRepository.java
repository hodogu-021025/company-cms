package com.company.cms.domain.post.repository;

import com.company.cms.domain.post.entity.PostComment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface PostCommentRepository extends JpaRepository<PostComment, Long> {

    // 계정을 지울 수 있는지: 댓글이 있으면(지우면 함께 사라진다) 지우지 않고 잠근다
    boolean existsByAuthorId(Long authorId);

    // 목록의 댓글 수: 글마다 지우지 않은 댓글(답글 포함) 수. [글 id, 수] 로 돌려준다 (쿼리 한 번, 댓글 없는 글은 빠진다)
    @Query("SELECT c.post.id, COUNT(c) FROM PostComment c WHERE c.post.id IN :postIds AND c.deletedAt IS NULL GROUP BY c.post.id")
    List<Object[]> countLiveByPostIds(@Param("postIds") java.util.Collection<Long> postIds);

    // 글의 댓글 전부(답글 포함) 쓴 순서대로. 작성자를 함께 읽어 댓글마다 사용자를 다시 읽지 않는다 (쿼리 한 번)
    @Query("SELECT c FROM PostComment c JOIN FETCH c.author WHERE c.post.id = :postId ORDER BY c.id")
    List<PostComment> findAllByPostIdWithAuthor(@Param("postId") Long postId);
}
