package com.company.cms.domain.approval.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import jakarta.persistence.CascadeType;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

// 결재 문서 한 건 (기안서·지출결의서). 상태 변화는 여기 메서드로만 한다:
//  임시저장(DRAFT) → 상신(IN_PROGRESS, 결재선 생성) → 단계마다 승인 → 마지막 단계 승인이면 APPROVED, 어느 단계든 반려면 REJECTED.
//  아무도 결재하기 전이면 기안자가 회수(WITHDRAWN)해 고친 뒤 다시 상신할 수 있다 (결재선은 그때 새로 만든다)
@Entity
@Table(name = "approval_documents")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ApprovalDocument extends BaseTimeEntity {

    public static final int MAX_TITLE = 200;
    public static final int MAX_CONTENT = 10_000;
    public static final int MAX_PAYEE = 100;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "document_id")
    private Long id;

    @Column(name = "doc_no", length = 20)
    private String docNo;

    @Enumerated(EnumType.STRING)
    @Column(name = "form", length = 20, nullable = false)
    private ApprovalForm form;

    @Column(name = "title", length = MAX_TITLE, nullable = false)
    private String title;

    @Column(name = "content", columnDefinition = "TEXT", nullable = false)
    private String content;

    @Column(name = "amount")
    private Long amount;

    @Column(name = "expense_date")
    private LocalDate expenseDate;

    @Column(name = "payee", length = MAX_PAYEE)
    private String payee;

    @Column(name = "drafter_id", nullable = false)
    private Long drafterId;

    @Column(name = "drafter_name", length = 50, nullable = false)
    private String drafterName;

    @Column(name = "drafter_department", length = 50)
    private String drafterDepartment;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private ApprovalStatus status;

    @Column(name = "current_step")
    private Integer currentStep;

    @Column(name = "submitted_at")
    private LocalDateTime submittedAt;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @OneToMany(mappedBy = "document", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("stepOrder ASC")
    private List<ApprovalStep> steps = new ArrayList<>();

    @ElementCollection
    @CollectionTable(name = "approval_ccs", joinColumns = @JoinColumn(name = "document_id"))
    private List<ApprovalCc> ccs = new ArrayList<>();

    public ApprovalDocument(ApprovalForm form, String title, String content, Long amount, LocalDate expenseDate, String payee,
                            Long drafterId, String drafterName, String drafterDepartment) {
        this.form = form;
        this.title = title;
        this.content = content;
        this.amount = amount;
        this.expenseDate = expenseDate;
        this.payee = payee;
        this.drafterId = drafterId;
        this.drafterName = drafterName;
        this.drafterDepartment = drafterDepartment;
        this.status = ApprovalStatus.DRAFT;
    }

    public void edit(ApprovalForm form, String title, String content, Long amount, LocalDate expenseDate, String payee) {
        assertEditable();
        this.form = form;
        this.title = title;
        this.content = content;
        this.amount = amount;
        this.expenseDate = expenseDate;
        this.payee = payee;
    }

    public void replaceCcs(List<ApprovalCc> next) {
        assertEditable();
        ccs.clear();
        ccs.addAll(next);
    }

    // 상신: 기안자 이름·부서를 지금 것으로 맞추고, 결재선을 새로 만든다. 문서번호는 처음 상신할 때만 받는다
    public void submit(String docNo, String drafterName, String drafterDepartment, List<StepPlan> line, LocalDateTime now) {
        assertEditable();
        if (line.isEmpty()) {
            throw new IllegalArgumentException("결재할 사람이 없어 상신할 수 없습니다.");
        }
        if (this.docNo == null) this.docNo = docNo;
        this.drafterName = drafterName;
        this.drafterDepartment = drafterDepartment;
        // 회수할 때 결재선을 비워 두므로 여기서는 새로 붙이기만 한다
        int order = 1;
        for (StepPlan plan : line) {
            steps.add(new ApprovalStep(this, order++, plan.role(), plan.department()));
        }
        this.status = ApprovalStatus.IN_PROGRESS;
        this.currentStep = 1;
        this.submittedAt = now;
        this.completedAt = null;
    }

    public Optional<ApprovalStep> current() {
        if (status != ApprovalStatus.IN_PROGRESS || currentStep == null) return Optional.empty();
        return steps.stream().filter(s -> s.getStepOrder() == currentStep).findFirst();
    }

    // 지금 단계를 승인한다. 마지막 단계면 문서가 승인되고 true
    public boolean approveCurrent(Long deciderId, String deciderName, String comment, LocalDateTime now) {
        ApprovalStep step = current().orElseThrow(() -> new IllegalStateException("결재할 단계가 없습니다."));
        step.decide(ApprovalDecision.APPROVED, deciderId, deciderName, comment, now);
        boolean last = step.getStepOrder() == steps.size();
        if (last) {
            this.status = ApprovalStatus.APPROVED;
            this.currentStep = null;
            this.completedAt = now;
        } else {
            this.currentStep = step.getStepOrder() + 1;
        }
        return last;
    }

    public void rejectCurrent(Long deciderId, String deciderName, String comment, LocalDateTime now) {
        ApprovalStep step = current().orElseThrow(() -> new IllegalStateException("결재할 단계가 없습니다."));
        step.decide(ApprovalDecision.REJECTED, deciderId, deciderName, comment, now);
        this.status = ApprovalStatus.REJECTED;
        this.currentStep = null;
        this.completedAt = now;
    }

    // 회수: 진행 중이고 아직 아무도 결재하지 않았을 때만. 결재선은 지우고(다시 상신할 때 새로 만든다) 고칠 수 있는 상태로
    public void withdraw() {
        if (!canWithdraw()) {
            throw new IllegalArgumentException("결재가 시작되기 전의 진행 중 문서만 회수할 수 있습니다.");
        }
        steps.clear();
        this.status = ApprovalStatus.WITHDRAWN;
        this.currentStep = null;
        this.submittedAt = null;
    }

    public boolean canWithdraw() {
        return status == ApprovalStatus.IN_PROGRESS && steps.stream().noneMatch(ApprovalStep::isDecided);
    }

    public boolean decidedBy(Long userId) {
        return steps.stream().anyMatch(s -> userId.equals(s.getDeciderId()));
    }

    public boolean hasCc(Long userId) {
        return ccs.stream().anyMatch(c -> c.getUserId().equals(userId));
    }

    private void assertEditable() {
        if (!status.editable()) {
            throw new IllegalArgumentException("임시저장이나 회수한 문서만 고칠 수 있습니다.");
        }
    }

    // 상신할 때 만들 결재 단계 (역할과, 팀장 단계면 부서)
    public record StepPlan(ApprovalStepRole role, String department) {
    }
}
