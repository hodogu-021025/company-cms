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
@Entity
@Table(name = "chat_faq_rules")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ChatFaqRule extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "rule_id")
    private Long id;

    // 쉼표로 구분한 키워드 목록
    @Column(name = "keywords", length = 500, nullable = false)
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
