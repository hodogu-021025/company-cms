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

    @OneToMany(mappedBy = "inquiry", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<InquiryAnswer> answers = new ArrayList<>();

    @Builder
    public Inquiry(String inquirerName, String email, String phone, String subject, String message) {
        this.inquirerName = inquirerName;
        this.email = email;
        this.phone = phone;
        this.subject = subject;
        this.message = message;
        this.status = InquiryStatus.PENDING;
    }

    public void assignUser(User user) {
        this.assignedUser = user;
        this.status = InquiryStatus.IN_PROGRESS;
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

}