package com.company.cms.domain.inquiry.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import com.company.cms.domain.user.entity.User;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "inquiries")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Inquiry extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "inquiry_id")
    private Long id;

    @Column(name = "inquirer_name", length = 50, nullable = false)
    private String inquirerName;

    @Column(name = "email", length = 100, nullable = false)
    private String email;

    @Column(name = "phone", length = 30)
    private String phone;

    @Column(name = "subject", length = 255, nullable = false)
    private String subject;

    @Lob
    @Column(name = "message", columnDefinition = "TEXT", nullable = false)
    private String message;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private InquiryStatus status;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_user_id")
    private User assignedUser;

    // 문의 등록은 로그인이 필수라 항상 값이 채워진다(과거 로그인 없이 등록된 문의만 null).
    // "My 문의" 조회는 이메일 일치가 아니라 이 값을 기준으로 해야, 로그인 상태에서 문의 폼의
    // 이메일 입력칸을 다른 사람 이메일로 바꿔 제출해도 그 사람의 "My 문의"에 잘못 섞이지 않는다.
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "submitted_by_user_id")
    private User submittedByUser;

    @OneToMany(mappedBy = "inquiry", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<InquiryAnswer> answers = new ArrayList<>();

    @OneToMany(mappedBy = "inquiry", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<InquiryAttachment> attachments = new ArrayList<>();

    @Builder
    public Inquiry(String inquirerName, String email, String phone, String subject, String message, User submittedByUser) {
        this.inquirerName = inquirerName;
        this.email = email;
        this.phone = phone;
        this.subject = subject;
        this.message = message;
        this.status = InquiryStatus.PENDING;
        this.submittedByUser = submittedByUser;
    }

    public void addAnswer(InquiryAnswer answer) {
        this.answers.add(answer);
        if (this.assignedUser == null) {
            this.assignedUser = answer.getAuthor();
        }
        complete();
    }

    public void complete() {
        if (this.status == InquiryStatus.COMPLETED) {
            return;
        }
        this.status = InquiryStatus.COMPLETED;
    }

    public void update(String inquirerName, String email, String phone, String subject, String message) {
        this.inquirerName = inquirerName;
        this.email = email;
        this.phone = phone;
        this.subject = subject;
        this.message = message;
    }

    // 지연 로딩된 연관관계라도 식별자만 비교하는 것이라 프록시를 초기화(추가 쿼리)하지 않는다.
    public boolean isSubmittedBy(Long userId) {
        return submittedByUser != null && submittedByUser.getId().equals(userId);
    }

}