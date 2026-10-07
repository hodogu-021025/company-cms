package com.company.cms.domain.career.entity;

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

import java.util.Arrays;
import java.util.List;

// 적성검사 문항 (V37, V42). 필수 문항은 틀리면 불합격, 선택 문항은 맞히면 points 만큼 가산점.
// postingGroup 이 null 이면 모든 직군 공통, postingId 가 null 이면 그 직군 공통, 값이 있으면 그 공고 지원자에게만. 보기는 줄바꿈으로 나눠 한 칸에 둔다
@Entity
@Table(name = "aptitude_questions")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AptitudeQuestion extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "question_id")
    private Long id;

    // 동시 수정 방지: 문항을 고치는 사이 응시가 시작돼 출제 표시(served)가 붙으면 고친 내용을 저장하지 않는다 (409).
    // 예전에는 수정이 출제 표시를 지워 "출제된 문항은 정답을 바꿀 수 없다"가 깨질 수 있었다
    @jakarta.persistence.Version
    @Column(name = "version", nullable = false)
    private long version;

    @Column(name = "posting_group", length = 20)
    private String postingGroup;

    @Column(name = "posting_id", length = 80)
    private String postingId;

    @Column(name = "required", nullable = false)
    private boolean required;

    @Column(name = "question", length = 1000, nullable = false)
    private String question;

    @Column(name = "choices", length = 2000, nullable = false)
    private String choices;

    @Column(name = "answer_index", nullable = false)
    private int answerIndex;

    @Column(name = "points", nullable = false)
    private int points;

    @Column(name = "active", nullable = false)
    private boolean active;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    // 한 번이라도 출제됐는지 (V53). 출제된 문항은 문항·보기·정답·필수 여부·가산점을 고치거나 지울 수 없다
    @Column(name = "served", nullable = false)
    private boolean served;

    public AptitudeQuestion(String postingGroup, String postingId, boolean required, String question, String choices, int answerIndex, int points, boolean active, int sortOrder) {
        this.postingGroup = postingGroup;
        this.postingId = postingId;
        this.required = required;
        this.question = question;
        this.choices = choices;
        this.answerIndex = answerIndex;
        this.points = points;
        this.active = active;
        this.sortOrder = sortOrder;
    }

    public void update(String postingGroup, String postingId, boolean required, String question, String choices, int answerIndex, int points, boolean active, int sortOrder) {
        this.postingGroup = postingGroup;
        this.postingId = postingId;
        this.required = required;
        this.question = question;
        this.choices = choices;
        this.answerIndex = answerIndex;
        this.points = points;
        this.active = active;
        this.sortOrder = sortOrder;
    }

    public List<String> choiceList() {
        return Arrays.asList(choices.split("\n"));
    }

    public boolean isCorrect(Integer choice) {
        return choice != null && choice == answerIndex;
    }
}
