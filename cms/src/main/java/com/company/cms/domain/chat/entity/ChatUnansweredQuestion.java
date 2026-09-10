package com.company.cms.domain.chat.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

// 챗봇이 답하지 못한 질문 한 건. 관리자 화면에서 normalizedQuestion 기준으로 묶어 횟수를 센다.
@Entity
@Table(name = "chat_unanswered_questions")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ChatUnansweredQuestion extends BaseTimeEntity {

    public static final int MAX_LENGTH = 300;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "question_id")
    private Long id;

    @Column(name = "question", length = MAX_LENGTH, nullable = false)
    private String question;

    @Column(name = "normalized_question", length = MAX_LENGTH, nullable = false)
    private String normalizedQuestion;

    // 비회원 질문이면 null
    @Column(name = "user_id")
    private Long userId;

    public ChatUnansweredQuestion(String question, String normalizedQuestion, Long userId) {
        this.question = question;
        this.normalizedQuestion = normalizedQuestion;
        this.userId = userId;
    }
}
