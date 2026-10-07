package com.company.cms.domain.approval.service;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.common.tx.AfterTransaction;
import com.company.cms.domain.approval.dto.ApprovalDetail;
import com.company.cms.domain.approval.dto.ApprovalInput;
import com.company.cms.domain.approval.dto.ApprovalPerson;
import com.company.cms.domain.approval.dto.ApprovalSummary;
import com.company.cms.domain.approval.entity.ApprovalAction;
import com.company.cms.domain.approval.entity.ApprovalAttachment;
import com.company.cms.domain.approval.entity.ApprovalCc;
import com.company.cms.domain.approval.entity.ApprovalDocument;
import com.company.cms.domain.approval.entity.ApprovalForm;
import com.company.cms.domain.approval.entity.ApprovalHistory;
import com.company.cms.domain.approval.entity.ApprovalStatus;
import com.company.cms.domain.approval.entity.ApprovalStep;
import com.company.cms.domain.approval.entity.ApprovalStepRole;
import com.company.cms.domain.approval.repository.ApprovalAttachmentRepository;
import com.company.cms.domain.approval.repository.ApprovalDocumentRepository;
import com.company.cms.domain.approval.repository.ApprovalHistoryRepository;
import com.company.cms.common.storage.FileStorageService;
import com.company.cms.domain.notification.entity.NotificationType;
import com.company.cms.domain.notification.service.NotificationService;
import com.company.cms.domain.stream.event.IntranetStreamEvent;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

// 전자결재 (1차: 기안서·지출결의서).
//  결재선은 상신할 때 자동으로 만든다: 기안자 부서에 (기안자 말고) 사용 중인 팀장이 있으면 팀장 → 관리자, 없으면 관리자만.
//  팀장·관리자가 기안하면 팀장 단계는 없다. 자기 문서는 결재하지 않고, 한 사람이 두 단계를 모두 결재하지 않는다 (휴가 승인과 같은 규칙).
//  상신 뒤 그 부서 팀장이 없어지면(퇴사·이동) 관리자가 팀장 단계를 대신 결재한다
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ApprovalService {

    public static final int PAGE_SIZE = 10;
    public static final long MAX_AMOUNT = 100_000_000_000L;
    // 알림 본문(500자)에 넣는 제목·사유는 이 길이에서 자른다
    private static final int NOTIFICATION_EXCERPT = 120;

    public enum Box { PENDING, DRAFTED, CC, DONE }

    private final ApprovalDocumentRepository documentRepository;
    private final ApprovalHistoryRepository historyRepository;
    private final ApprovalAttachmentRepository attachmentRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final FileStorageService fileStorageService;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;

    // ── 결재함 ──

    public PageResponse<ApprovalSummary> box(AuthenticatedUser me, Box box, int page) {
        PageRequest pageable = PageRequest.of(Math.max(page, 0), PAGE_SIZE);
        Page<ApprovalDocument> result = switch (box) {
            case PENDING -> documentRepository.findPending(me.userId(), me.isManager(), me.isAdmin(), myDepartment(me), leadDepartments(), pageable);
            case DRAFTED -> documentRepository.findByDrafterIdOrderByUpdatedAtDescIdDesc(me.userId(), pageable);
            case CC -> documentRepository.findCc(me.userId(), pageable);
            case DONE -> documentRepository.findDecidedBy(me.userId(), pageable);
        };
        return PageResponse.from(result, ApprovalSummary::from);
    }

    // 결재 대기 수 (결재함 탭·메뉴 표시)
    public long pendingCount(AuthenticatedUser me) {
        if (!me.isManager() && !me.isAdmin()) return 0;
        return documentRepository.countPending(me.userId(), me.isManager(), me.isAdmin(), myDepartment(me), leadDepartments());
    }

    // ── 문서 ──

    public ApprovalDetail detail(Long id, AuthenticatedUser me) {
        ApprovalDocument doc = find(id);
        assertCanView(doc, me);
        return toDetail(doc, me);
    }

    @Transactional
    public ApprovalDetail create(AuthenticatedUser me, ApprovalInput input) {
        User drafter = findUser(me.userId());
        Fields f = validate(input);
        ApprovalDocument doc = new ApprovalDocument(f.form(), f.title(), f.content(), f.amount(), f.expenseDate(), f.payee(),
                drafter.getId(), drafter.getFullName(), drafter.getDepartment());
        doc.replaceCcs(ccsOf(input.ccUserIds(), me.userId()));
        documentRepository.save(doc);
        return toDetail(doc, me);
    }

    @Transactional
    public ApprovalDetail update(Long id, AuthenticatedUser me, ApprovalInput input) {
        ApprovalDocument doc = lockOwn(id, me);
        Fields f = validate(input);
        doc.edit(f.form(), f.title(), f.content(), f.amount(), f.expenseDate(), f.payee());
        doc.replaceCcs(ccsOf(input.ccUserIds(), me.userId()));
        return toDetail(doc, me);
    }

    // 임시저장 문서만 지운다 (한 번이라도 상신한 문서는 번호와 이력이 남아야 해 지우지 않는다). 첨부 파일은 지운 뒤 저장소에서도 지운다
    @Transactional
    public void delete(Long id, AuthenticatedUser me) {
        ApprovalDocument doc = lockOwn(id, me);
        if (doc.getStatus() != ApprovalStatus.DRAFT) {
            throw new IllegalArgumentException("임시저장 문서만 삭제할 수 있습니다.");
        }
        List<String> files = attachmentRepository.findByDocumentIdOrderByIdAsc(id).stream().map(ApprovalAttachment::getStoredUrl).toList();
        documentRepository.delete(doc);
        AfterTransaction.afterCommit(() -> files.forEach(fileStorageService::delete));
    }

    @Transactional
    public ApprovalDetail submit(Long id, AuthenticatedUser me) {
        ApprovalDocument doc = lockOwn(id, me);
        if (!doc.getStatus().editable()) {
            throw new IllegalArgumentException("이미 상신한 문서입니다.");
        }
        // 저장된 내용이 지금 규칙에도 맞는지 다시 본다 (지출결의서 필수 칸 등)
        validate(new ApprovalInput(doc.getForm(), doc.getTitle(), doc.getContent(), doc.getAmount(), doc.getExpenseDate(), doc.getPayee(), List.of()));
        User drafter = findUser(me.userId());
        List<ApprovalDocument.StepPlan> line = lineFor(drafter, me);
        LocalDateTime now = now();
        String docNo = doc.getDocNo() == null ? nextDocNo(now.getYear()) : null;
        doc.submit(docNo, drafter.getFullName(), drafter.getDepartment(), line, now);
        record(doc, ApprovalAction.SUBMIT, drafter, null, now);

        Set<Long> notified = new LinkedHashSet<>();
        notifyApprovers(doc, notified);
        String title = "참조 문서 · " + doc.getForm().label();
        for (ApprovalCc cc : doc.getCcs()) {
            notificationService.notify(cc.getUserId(), NotificationType.APPROVAL_CC, title, doc.getDrafterName() + ": " + excerpt(doc.getTitle()), link(doc));
            notified.add(cc.getUserId());
        }
        refreshCards(notified);
        return toDetail(doc, me);
    }

    @Transactional
    public ApprovalDetail withdraw(Long id, AuthenticatedUser me) {
        ApprovalDocument doc = lockOwn(id, me);
        doc.withdraw();
        record(doc, ApprovalAction.WITHDRAW, findUser(me.userId()), null, now());
        return toDetail(doc, me);
    }

    @Transactional
    public ApprovalDetail approve(Long id, AuthenticatedUser me, String comment) {
        ApprovalDocument doc = lockForDecision(id, me);
        User decider = findUser(me.userId());
        LocalDateTime now = now();
        String note = comment(comment);
        boolean finished = doc.approveCurrent(decider.getId(), decider.getFullName(), note, now);
        record(doc, ApprovalAction.APPROVE, decider, note, now);
        // 팀장 단계를 관리자가 대신 결재했는데 다음 관리자 단계를 결재할 다른 관리자가 없으면(관리자 1명) 문서가 영원히 멈춘다.
        // 그때는 대신 결재한 관리자의 승인으로 최종 승인까지 끝낸다 (이력에 그 사실을 남긴다)
        if (!finished && me.isAdmin() && nextIsAdminStepWithoutOtherAdmin(doc, decider.getId())) {
            String autoNote = "결재할 다른 관리자가 없어 대신 결재와 함께 최종 승인";
            finished = doc.approveCurrent(decider.getId(), decider.getFullName(), autoNote, now);
            record(doc, ApprovalAction.APPROVE, decider, autoNote, now);
        }
        Set<Long> notified = new LinkedHashSet<>();
        if (finished) {
            notificationService.notify(doc.getDrafterId(), NotificationType.APPROVAL_APPROVED, "결재 완료 · " + doc.getForm().label(),
                    excerpt(doc.getTitle()) + " 문서가 최종 승인됐습니다.", link(doc));
            notified.add(doc.getDrafterId());
        } else {
            notifyApprovers(doc, notified);
        }
        refreshCards(notified);
        return toDetail(doc, me);
    }

    @Transactional
    public ApprovalDetail reject(Long id, AuthenticatedUser me, String comment) {
        String note = comment(comment);
        if (note == null) {
            throw new IllegalArgumentException("반려 사유를 입력해주세요.");
        }
        ApprovalDocument doc = lockForDecision(id, me);
        User decider = findUser(me.userId());
        LocalDateTime now = now();
        doc.rejectCurrent(decider.getId(), decider.getFullName(), note, now);
        record(doc, ApprovalAction.REJECT, decider, note, now);
        notificationService.notify(doc.getDrafterId(), NotificationType.APPROVAL_REJECTED, "결재 반려 · " + doc.getForm().label(),
                decider.getFullName() + ": " + excerpt(note), link(doc));
        refreshCards(Set.of(doc.getDrafterId()));
        return toDetail(doc, me);
    }

    // 결재가 끝난(승인·반려) 내 문서의 내용으로 새 임시저장 문서를 만든다 (반려된 문서를 고쳐 다시 올릴 때). 첨부는 옮기지 않는다.
    // 진행 중인 문서는 회수해서 고치면 되므로 복사하지 않는다 (같은 내용이 두 번 올라가지 않게)
    @Transactional
    public ApprovalDetail copy(Long id, AuthenticatedUser me) {
        ApprovalDocument source = find(id);
        if (!source.getDrafterId().equals(me.userId())) {
            throw new AccessDeniedException("내가 기안한 문서만 다시 기안할 수 있습니다.");
        }
        if (!canCopy(source)) {
            throw new IllegalArgumentException("결재가 끝난 문서만 다시 기안할 수 있습니다.");
        }
        User drafter = findUser(me.userId());
        ApprovalDocument doc = new ApprovalDocument(source.getForm(), source.getTitle(), source.getContent(), source.getAmount(),
                source.getExpenseDate(), source.getPayee(), drafter.getId(), drafter.getFullName(), drafter.getDepartment());
        doc.replaceCcs(ccsOf(source.getCcs().stream().map(ApprovalCc::getUserId).toList(), me.userId()));
        documentRepository.save(doc);
        return toDetail(doc, me);
    }

    // ── 권한 (첨부 서비스도 쓴다) ──

    // 볼 수 있는 사람: 기안자, (상신한 문서라면) 관리자·참조자·결재한 사람·그 부서 팀장
    void assertCanView(ApprovalDocument doc, AuthenticatedUser me) {
        if (doc.getDrafterId().equals(me.userId())) return;
        boolean submitted = doc.getStatus() != ApprovalStatus.DRAFT && doc.getStatus() != ApprovalStatus.WITHDRAWN;
        if (submitted) {
            if (me.isAdmin() || doc.hasCc(me.userId()) || doc.decidedBy(me.userId())) return;
            String department = myDepartment(me);
            boolean leadOfLine = me.isManager() && department != null && doc.getSteps().stream()
                    .anyMatch(s -> s.getRole() == ApprovalStepRole.TEAM_LEAD && department.equals(s.getDepartment()));
            if (leadOfLine) return;
        }
        throw new AccessDeniedException("이 문서를 볼 수 없습니다.");
    }

    ApprovalDocument lockOwn(Long id, AuthenticatedUser me) {
        ApprovalDocument doc = documentRepository.findForUpdate(id).orElseThrow(() -> new EntityNotFoundException("결재 문서를 찾을 수 없습니다."));
        if (!doc.getDrafterId().equals(me.userId())) {
            throw new AccessDeniedException("내가 기안한 문서만 고칠 수 있습니다.");
        }
        return doc;
    }

    ApprovalDocument find(Long id) {
        return documentRepository.findById(id).orElseThrow(() -> new EntityNotFoundException("결재 문서를 찾을 수 없습니다."));
    }

    private boolean canDecide(ApprovalDocument doc, AuthenticatedUser me) {
        if (doc.getDrafterId().equals(me.userId())) return false;
        ApprovalStep step = doc.current().orElse(null);
        if (step == null || doc.decidedBy(me.userId())) return false;
        if (step.getRole() == ApprovalStepRole.ADMIN) return me.isAdmin();
        String department = myDepartment(me);
        if (me.isManager() && department != null && department.equals(step.getDepartment())) return true;
        // 그 부서에 결재할 팀장이 없어졌으면 관리자가 대신
        return me.isAdmin() && !userRepository.existsActiveManagerInDepartment(step.getDepartment(), doc.getDrafterId());
    }

    private ApprovalDocument lockForDecision(Long id, AuthenticatedUser me) {
        ApprovalDocument doc = documentRepository.findForUpdate(id).orElseThrow(() -> new EntityNotFoundException("결재 문서를 찾을 수 없습니다."));
        if (doc.getStatus() != ApprovalStatus.IN_PROGRESS) {
            throw new IllegalArgumentException("결재가 끝났거나 진행 중이 아닌 문서입니다.");
        }
        if (!canDecide(doc, me)) {
            throw new AccessDeniedException("지금 이 문서를 결재할 차례가 아닙니다.");
        }
        return doc;
    }

    // ── 내부 ──

    // 결재선: 기안자가 팀장·관리자가 아니고 부서에 (기안자 말고) 사용 중인 팀장이 있으면 팀장 단계, 마지막은 늘 관리자
    private List<ApprovalDocument.StepPlan> lineFor(User drafter, AuthenticatedUser me) {
        List<ApprovalDocument.StepPlan> line = new ArrayList<>();
        String department = drafter.getDepartment();
        if (!me.isManager() && !me.isAdmin() && department != null
                && userRepository.existsActiveManagerInDepartment(department, drafter.getId())) {
            line.add(new ApprovalDocument.StepPlan(ApprovalStepRole.TEAM_LEAD, department));
        }
        if (documentRepository.findActiveAdminIds().stream().noneMatch(adminId -> !adminId.equals(drafter.getId()))) {
            throw new IllegalArgumentException("결재할 관리자가 없어 상신할 수 없습니다.");
        }
        line.add(new ApprovalDocument.StepPlan(ApprovalStepRole.ADMIN, null));
        return line;
    }

    // 지금 단계가 관리자 단계이고, 결재할 수 있는 관리자가 방금 결재한 사람뿐인지 (기안자·이미 결재한 사람은 결재하지 못한다)
    private boolean nextIsAdminStepWithoutOtherAdmin(ApprovalDocument doc, Long deciderId) {
        ApprovalStep step = doc.current().orElse(null);
        if (step == null || step.getRole() != ApprovalStepRole.ADMIN) return false;
        return documentRepository.findActiveAdminIds().stream()
                .noneMatch(adminId -> !adminId.equals(deciderId) && !adminId.equals(doc.getDrafterId()) && !doc.decidedBy(adminId));
    }

    // 그 부서의 팀장이 빠졌을 때(잠김·권한 회수·부서 이동, LeadLeftEvent): 그 부서의 팀장 단계에서 기다리는 문서 중
    // 결재할 팀장이 이제 없는 것을 관리자에게 "대신 결재" 요청으로 알린다. 결재함에는 이미 보이지만 알림이 없어 놓쳤다.
    // 이벤트를 보낸 트랜잭션이 끝난 뒤에 불리므로 새 트랜잭션에서 한다
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
    public int handOverToAdmins(String department) {
        if (department == null) return 0;
        Set<Long> notified = new LinkedHashSet<>();
        int handed = 0;
        for (ApprovalDocument doc : documentRepository.findWaitingAtLeadStep(department)) {
            if (userRepository.existsActiveManagerInDepartment(department, doc.getDrafterId())) continue;
            String title = "결재 요청 · " + doc.getForm().label() + " (팀장 대신)";
            String body = doc.getDrafterName() + ": " + excerpt(doc.getTitle());
            for (Long adminId : documentRepository.findActiveAdminIds()) {
                if (adminId.equals(doc.getDrafterId())) continue;
                notificationService.notify(adminId, NotificationType.APPROVAL_REQUESTED, title, body, link(doc));
                notified.add(adminId);
            }
            handed++;
        }
        refreshCards(notified);
        return handed;
    }

    // 참조자로 고를 수 있는 사람: 사용 중인 직원·팀장·관리자 (나는 뺀다). 부서가 없는 직원(관리자 등)도 넣는다
    public List<com.company.cms.domain.approval.dto.ApprovalCcCandidate> ccCandidates(AuthenticatedUser me) {
        return documentRepository.findCcCandidates().stream().filter(c -> !c.id().equals(me.userId())).toList();
    }

    // 지금 단계를 결재할 사람들에게 "결재 요청" 알림
    private void notifyApprovers(ApprovalDocument doc, Set<Long> notified) {
        ApprovalStep step = doc.current().orElse(null);
        if (step == null) return;
        List<Long> approvers = step.getRole() == ApprovalStepRole.TEAM_LEAD
                ? documentRepository.findActiveManagerIds(step.getDepartment(), doc.getDrafterId())
                : documentRepository.findActiveAdminIds();
        // 팀장 단계인데 그 부서에 결재할 팀장이 없으면(상신 뒤 퇴사·이동) 관리자가 대신 결재하므로 관리자에게 알린다
        if (approvers.isEmpty() && step.getRole() == ApprovalStepRole.TEAM_LEAD) {
            approvers = documentRepository.findActiveAdminIds();
        }
        String title = "결재 요청 · " + doc.getForm().label();
        String body = doc.getDrafterName() + ": " + excerpt(doc.getTitle());
        for (Long approverId : approvers) {
            if (approverId.equals(doc.getDrafterId()) || doc.decidedBy(approverId)) continue;
            notificationService.notify(approverId, NotificationType.APPROVAL_REQUESTED, title, body, link(doc));
            notified.add(approverId);
        }
    }

    private void refreshCards(Set<Long> recipients) {
        if (!recipients.isEmpty()) {
            eventPublisher.publishEvent(IntranetStreamEvent.notifications(recipients, false));
        }
    }

    private void record(ApprovalDocument doc, ApprovalAction action, User actor, String comment, LocalDateTime at) {
        historyRepository.save(new ApprovalHistory(doc.getId(), action, actor.getId(), actor.getFullName(), comment, at));
    }

    private String nextDocNo(int year) {
        documentRepository.bumpDocCounter(year);
        long no = documentRepository.lastInsertId();
        return String.format("%d-%04d", year, no);
    }

    // 참조자: 사용 중인 직원·팀장·관리자만, 기안자 본인과 중복은 뺀다
    private List<ApprovalCc> ccsOf(List<Long> ids, Long drafterId) {
        if (ids == null || ids.isEmpty()) return List.of();
        Set<Long> wanted = new LinkedHashSet<>(ids);
        wanted.remove(drafterId);
        wanted.remove(null);
        if (wanted.isEmpty()) return List.of();
        Map<Long, ApprovalPerson> found = documentRepository.findActiveStaff(wanted).stream()
                .collect(Collectors.toMap(ApprovalPerson::id, Function.identity(), (a, b) -> a));
        if (found.size() != wanted.size()) {
            throw new IllegalArgumentException("참조자는 사용 중인 직원만 고를 수 있습니다.");
        }
        return wanted.stream().map(found::get).map(p -> new ApprovalCc(p.id(), p.fullName())).toList();
    }

    private record Fields(ApprovalForm form, String title, String content, Long amount, java.time.LocalDate expenseDate, String payee) {
    }

    private Fields validate(ApprovalInput input) {
        String title = clean(input.title());
        String content = input.content() == null ? null : input.content().strip();
        if (title == null) throw new IllegalArgumentException("제목을 입력해주세요.");
        if (content == null || content.isEmpty()) throw new IllegalArgumentException("내용을 입력해주세요.");
        if (input.form() != ApprovalForm.EXPENSE) {
            return new Fields(input.form(), title, content, null, null, null);
        }
        if (input.amount() == null || input.amount() <= 0) throw new IllegalArgumentException("지출 금액을 입력해주세요.");
        if (input.amount() > MAX_AMOUNT) throw new IllegalArgumentException("지출 금액이 너무 큽니다.");
        if (input.expenseDate() == null) throw new IllegalArgumentException("지출일을 입력해주세요.");
        String payee = clean(input.payee());
        if (payee == null) throw new IllegalArgumentException("거래처·사용처를 입력해주세요.");
        return new Fields(input.form(), title, content, input.amount(), input.expenseDate(), payee);
    }

    private ApprovalDetail toDetail(ApprovalDocument doc, AuthenticatedUser me) {
        boolean mine = doc.getDrafterId().equals(me.userId());
        boolean editable = mine && doc.getStatus().editable();
        List<ApprovalDetail.Step> steps = doc.getSteps().stream()
                .map(s -> new ApprovalDetail.Step(s.getStepOrder(), s.getRole(), s.getDepartment(), s.getDecision(), s.getDeciderName(),
                        s.getDecidedAt(), s.getComment(), doc.getCurrentStep() != null && doc.getCurrentStep() == s.getStepOrder()))
                .toList();
        List<ApprovalDetail.Cc> ccs = doc.getCcs().stream().map(c -> new ApprovalDetail.Cc(c.getUserId(), c.getUserName())).toList();
        List<ApprovalDetail.History> history = doc.getId() == null ? List.of() : historyRepository.findByDocumentIdOrderByIdAsc(doc.getId()).stream()
                .map(h -> new ApprovalDetail.History(h.getAction(), h.getActorName(), h.getComment(), h.getCreatedAt())).toList();
        List<ApprovalDetail.Attachment> attachments = doc.getId() == null ? List.of() : attachmentRepository.findByDocumentIdOrderByIdAsc(doc.getId()).stream()
                .map(a -> new ApprovalDetail.Attachment(a.getId(), a.getOriginalFilename(), a.getFileSize())).toList();
        ApprovalDetail.Permissions permissions = new ApprovalDetail.Permissions(
                editable,
                mine && doc.getStatus() == ApprovalStatus.DRAFT,
                editable,
                mine && doc.canWithdraw(),
                doc.getStatus() == ApprovalStatus.IN_PROGRESS && canDecide(doc, me),
                mine && canCopy(doc));
        return new ApprovalDetail(doc.getId(), doc.getDocNo(), doc.getForm(), doc.getTitle(), doc.getContent(), doc.getAmount(),
                doc.getExpenseDate(), doc.getPayee(), doc.getDrafterId(), doc.getDrafterName(), doc.getDrafterDepartment(), doc.getStatus(),
                doc.getCurrentStep(), doc.getSubmittedAt(), doc.getCompletedAt(), doc.getCreatedAt(), steps, ccs, history, attachments, permissions);
    }

    private String myDepartment(AuthenticatedUser me) {
        return userRepository.findDepartmentById(me.userId()).orElse(null);
    }

    // 사용 중인 팀장이 있는 부서들. 비어 있으면 NOT IN () 이 되지 않게 아무 부서와도 겹치지 않는 값을 넣는다
    private Set<String> leadDepartments() {
        Set<String> departments = new HashSet<>(userRepository.findDepartmentsWithActiveManager());
        if (departments.isEmpty()) departments.add("");
        return departments;
    }

    private User findUser(Long id) {
        return userRepository.findById(id).orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
    }

    private static boolean canCopy(ApprovalDocument doc) {
        return doc.getStatus() == ApprovalStatus.APPROVED || doc.getStatus() == ApprovalStatus.REJECTED;
    }

    // 알림 본문에 넣을 제목·사유 (길면 자른다)
    private static String excerpt(String text) {
        String oneLine = text.replaceAll("\\s+", " ").strip();
        return oneLine.length() <= NOTIFICATION_EXCERPT ? oneLine : oneLine.substring(0, NOTIFICATION_EXCERPT - 1) + "…";
    }

    private static String link(ApprovalDocument doc) {
        return "/intranet/approval/" + doc.getId();
    }

    // 결재 의견·반려 사유 (500자까지)
    private static String comment(String value) {
        String note = clean(value);
        if (note != null && note.length() > ApprovalStep.MAX_COMMENT) {
            throw new IllegalArgumentException("의견은 500자 이하여야 합니다.");
        }
        return note;
    }

    private static String clean(String value) {
        if (value == null) return null;
        String stripped = value.strip();
        return stripped.isEmpty() ? null : stripped;
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }
}
