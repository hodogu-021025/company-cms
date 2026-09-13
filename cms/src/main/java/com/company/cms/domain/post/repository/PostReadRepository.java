package com.company.cms.domain.post.repository;

import com.company.cms.domain.post.entity.PostRead;
import com.company.cms.domain.post.entity.PostReadId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface PostReadRepository extends JpaRepository<PostRead, PostReadId> {

    // 이미 읽은 글이면 아무 일도 하지 않는다 (원격 DB 왕복 한 번)
    @Modifying(clearAutomatically = true)
    @Query(value = "INSERT IGNORE INTO post_reads (post_id, user_id, read_at) VALUES (:postId, :userId, NOW(6))", nativeQuery = true)
    int insertIgnore(@Param("postId") Long postId, @Param("userId") Long userId);

    // 목록에 실린 글 가운데 이 사용자가 이미 읽은 글의 id
    @Query("SELECT r.id.postId FROM PostRead r WHERE r.id.userId = :userId AND r.id.postId IN :postIds")
    List<Long> findReadPostIds(@Param("userId") Long userId, @Param("postIds") Collection<Long> postIds);
}
