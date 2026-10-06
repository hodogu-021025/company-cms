package com.company.cms.domain.chat.repository;

import com.company.cms.domain.chat.dto.UnansweredQuestionSummary;
import com.company.cms.domain.chat.entity.ChatUnansweredQuestion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ChatUnansweredQuestionRepository extends JpaRepository<ChatUnansweredQuestion, Long> {

    // 자주 들어온 질문이 위로 오도록 횟수 내림차순, 같으면 최근 것 우선.
    // 대표 원문은 그룹 안에서 하나만 있으면 되므로 MAX 로 아무거나 고른다.
    // 10개씩 나눠 읽는다 (묶음 수는 COUNT(DISTINCT) 로 센다)
    @Query(value = """
        SELECT new com.company.cms.domain.chat.dto.UnansweredQuestionSummary(
            q.normalizedQuestion, MAX(q.question), COUNT(q), MAX(q.createdAt))
        FROM ChatUnansweredQuestion q
        GROUP BY q.normalizedQuestion
        ORDER BY COUNT(q) DESC, MAX(q.createdAt) DESC
        """,
        countQuery = "SELECT COUNT(DISTINCT q.normalizedQuestion) FROM ChatUnansweredQuestion q")
    org.springframework.data.domain.Page<UnansweredQuestionSummary> summarize(org.springframework.data.domain.Pageable pageable);

    @Modifying
    @Query("DELETE FROM ChatUnansweredQuestion q WHERE q.normalizedQuestion = :normalizedQuestion")
    int deleteByNormalizedQuestion(@Param("normalizedQuestion") String normalizedQuestion);

    // 보관 기간이 지난 미응답 질문 정리 (ChatQuestionService.purgeOld)
    @Modifying
    @Query("DELETE FROM ChatUnansweredQuestion q WHERE q.createdAt < :before")
    int deleteCreatedBefore(@Param("before") java.time.LocalDateTime before);
}
