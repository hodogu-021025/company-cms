package com.company.cms.domain.chat.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.util.Arrays;
import java.util.List;

// 관리자가 등록한 챗봇 답변 규칙. 질문에 keywords 중 하나라도 들어 있으면 answer 로 답한다.
// 챗봇(프론트 aiChatKnowledge.ts)은 이 규칙을 코드의 기본 규칙보다 먼저 검사한다 — 걸리기만 하면 기본 규칙의 점수와
// 상관없이 이 답을 쓴다. (V5 마이그레이션 주석의 "기본 규칙 뒤에 합쳐진다"는 옛 설명이다. V50 에서 테이블 설명을 바로잡았다)
@Entity
@Table(name = "chat_faq_rules")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ChatFaqRule extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "rule_id")
    private Long id;

    public static final int MAX_KEYWORDS_LENGTH = 500;

    // 쉼표로 구분한 키워드 목록
    @Column(name = "keywords", length = MAX_KEYWORDS_LENGTH, nullable = false)
    private String keywords;

    @Lob
    @Column(name = "answer", columnDefinition = "TEXT", nullable = false)
    private String answer;

    @Column(name = "link_label", length = 50)
    private String linkLabel;

    @Column(name = "link_to", length = 200)
    private String linkTo;

    @Column(name = "active", nullable = false)
    private boolean active;

    public ChatFaqRule(List<String> keywords, String answer, String linkLabel, String linkTo, boolean active) {
        update(keywords, answer, linkLabel, linkTo, active);
    }

    public void update(List<String> keywords, String answer, String linkLabel, String linkTo, boolean active) {
        this.keywords = String.join(",", keywords);
        this.answer = answer;
        this.linkLabel = blankToNull(linkLabel);
        this.linkTo = blankToNull(linkTo);
        this.active = active;
    }

    public List<String> keywordList() {
        return Arrays.stream(keywords.split(",")).map(String::strip).filter(k -> !k.isEmpty()).toList();
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
