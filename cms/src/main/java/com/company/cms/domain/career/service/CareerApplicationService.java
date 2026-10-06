package com.company.cms.domain.career.service;

import com.company.cms.common.exception.TooManyRequestsException;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.common.storage.AttachmentPolicy;
import com.company.cms.common.storage.FileStorageService;
import com.company.cms.common.util.PhoneNumberFormatter;
import com.company.cms.domain.career.dto.CareerApplicationRequest;
import com.company.cms.common.dto.PageResponse;
import com.company.cms.domain.career.dto.CareerApplicationResponse;
import com.company.cms.domain.career.dto.CareerPendingSummary;
import com.company.cms.domain.career.dto.MyApplicationResponse;
import com.company.cms.domain.career.entity.ApplicationStatus;
import com.company.cms.domain.career.entity.AptitudeAttempt;
import com.company.cms.domain.career.entity.CareerApplication;
import com.company.cms.domain.career.mail.CareerMailer;
import com.company.cms.domain.career.repository.AptitudeAttemptRepository;
import com.company.cms.domain.career.repository.CareerApplicationRepository;
import com.company.cms.domain.inquiry.dto.InquiryAttachmentDownload;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.service.SendRateLimiter;
import com.company.cms.domain.user.service.UserDepartmentLookup;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import com.company.cms.common.tx.AfterTransaction;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

// 채용 지원서: 로그인한 회원이 이력서 파일과 함께 접수하고, 관리자가 목록을 보고 상태를 바꾸며 파일을 받는다.
// 지원자 이름·이메일·연락처는 화면에서 받지 않고 계정에서 가져온다. 새 지원서는 적성검사(AptitudeTestService)를 통과해야 접수된다
@Service
public class CareerApplicationService {

    // 이력서로 받는 문서 형식. 게시글·문의 첨부 정책(AttachmentPolicy)과 달리 사진은 받지 않고 한글 문서를 받는다
    static final Set<String> RESUME_EXTENSIONS = Set.of("pdf", "doc", "docx", "hwp", "hwpx", "pptx", "zip");
    public static final String FILE_REQUIRED_MESSAGE = "이력서 파일을 첨부해주세요.";
    public static final String FILE_TYPE_MESSAGE = "이력서는 pdf, doc, docx, hwp, hwpx, pptx, zip 파일만 받습니다.";
    public static final String PHONE_REQUIRED_MESSAGE = "결과를 안내할 연락처가 계정에 없습니다. 마이페이지에서 연락처를 등록해주세요.";
    public static final String POSTING_NOT_FOUND_MESSAGE = "지원할 공고를 찾을 수 없습니다.";
    public static final String POSTING_CLOSED_MESSAGE = "접수가 마감된 공고입니다.";
    public static final String POSTING_NOT_OPEN_MESSAGE = "아직 접수를 시작하지 않은 공고입니다.";
    public static final String RESUME_PURGED_MESSAGE = "보관 기간이 지나 이력서 파일을 삭제했습니다.";
    // 이력서 보관 기간이 지나면 파일을 지우는 상태 (불합격·적성검사 탈락). 합격자 이력서는 남긴다
    static final List<ApplicationStatus> RESUME_PURGEABLE = List.of(ApplicationStatus.REJECTED, ApplicationStatus.TEST_FAILED);
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(CareerApplicationService.class);
    public static final String ALREADY_APPLIED_MESSAGE = "이번 채용 기간에 이미 지원한 공고입니다. 다음 채용 기간에 다시 지원해주세요.";
    public static final String TEST_STAGE_MESSAGE = "적성검사 단계의 지원서는 상태를 바꿀 수 없습니다.";
    // 관리자 기본 목록에서 빼는 상태 (적성검사를 통과하지 않은 지원서)
    private static final List<ApplicationStatus> TEST_STAGE = List.of(ApplicationStatus.TEST_IN_PROGRESS, ApplicationStatus.TEST_FAILED);

    private final CareerApplicationRepository repository;
    private final UserRepository userRepository;
    private final FileStorageService fileStorageService;
    private final SendRateLimiter ipLimiter;
    private final CareerMailer mailer;
    private final CareerPostingCatalog catalog;
    private final AptitudeAttemptRepository attemptRepository;
    private final AptitudeTestService testService;
    private final Clock clock;
    private final UserDepartmentLookup departmentLookup;
    // 결과가 정해진 뒤 이력서 파일을 남겨 두는 날 수
    private final int resumeRetentionDays;

    public CareerApplicationService(CareerApplicationRepository repository, UserRepository userRepository, FileStorageService fileStorageService,
                                    CareerMailer mailer, CareerPostingCatalog catalog, AptitudeAttemptRepository attemptRepository,
                                    AptitudeTestService testService, Clock clock, UserDepartmentLookup departmentLookup,
                                    @Value("${app.careers.max-applications-per-ip-per-hour:5}") int maxPerIpPerHour,
                                    @Value("${app.careers.resume-retention-days:180}") int resumeRetentionDays) {
        this.resumeRetentionDays = resumeRetentionDays;
        this.repository = repository;
        this.userRepository = userRepository;
        this.fileStorageService = fileStorageService;
        this.mailer = mailer;
        this.catalog = catalog;
        this.attemptRepository = attemptRepository;
        this.testService = testService;
        this.clock = clock;
        this.departmentLookup = departmentLookup;
        this.ipLimiter = new SendRateLimiter(maxPerIpPerHour, Duration.ofHours(1));
    }

    @Transactional
    public Long submit(CareerApplicationRequest request, MultipartFile file, Long userId, String clientIp) {
        User applicant = userRepository.findById(userId)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        if (applicant.getPhoneNumber() == null || applicant.getPhoneNumber().isBlank()) {
            throw new IllegalArgumentException(PHONE_REQUIRED_MESSAGE);
        }
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException(FILE_REQUIRED_MESSAGE);
        }
        if (file.getSize() > AttachmentPolicy.MAX_FILE_SIZE) {
            throw new IllegalArgumentException("파일 크기는 20MB를 초과할 수 없습니다.");
        }
        if (!RESUME_EXTENSIONS.contains(AttachmentPolicy.extensionOf(file.getOriginalFilename()))) {
            throw new IllegalArgumentException(FILE_TYPE_MESSAGE);
        }
        // 공고와 모집 기간은 서버 사본(CareerPostingCatalog)에서 가져온다 (화면이 보낸 제목·기간을 믿지 않는다)
        CareerPostingCatalog.Posting posting = catalog.find(request.postingGroup(), request.postingId())
                .orElseThrow(() -> new IllegalArgumentException(POSTING_NOT_FOUND_MESSAGE));
        if (posting.notYetPostedOn(LocalDate.now(clock))) {
            throw new IllegalArgumentException(POSTING_NOT_OPEN_MESSAGE);
        }
        if (posting.closedOn(LocalDate.now(clock))) {
            throw new IllegalArgumentException(POSTING_CLOSED_MESSAGE);
        }
        // 출제할 문항이 없으면 이력서를 올리기 전에 거절한다 (올린 뒤 검사를 시작하지 못해 파일만 남지 않게)
        testService.assertQuestionsAvailable(posting.group(), posting.id());
        // 재응시가 없으므로 같은 공고·같은 채용 기간에는 한 번만 지원한다 (다음 채용 기간 = 다음 게시일)
        if (repository.existsByApplicantUserIdAndPostingGroupAndPostingIdAndPostingPostedOn(userId, posting.group(), posting.id(), posting.postedOn())) {
            throw new IllegalArgumentException(ALREADY_APPLIED_MESSAGE);
        }
        // 같은 곳에서 파일을 계속 올려 저장소를 채우는 것을 막는다. 실제로 저장하는 요청만 세도록 검사들 뒤에 둔다
        // (마감·중복 같은 안내를 몇 번 받았다고 한 시간 막히지 않게)
        if (!ipLimiter.tryAcquire(clientIp)) {
            throw new TooManyRequestsException("지원서 접수가 너무 잦습니다. 한 시간 뒤에 다시 시도해주세요.");
        }
        String phone = PhoneNumberFormatter.normalize(applicant.getPhoneNumber());
        String storedUrl = fileStorageService.store(file);
        // 접수가 끝내 저장되지 않으면(동시에 낸 중복 지원 등) 방금 올린 파일을 지운다
        AfterTransaction.afterRollback(() -> deleteFileQuietly(storedUrl));
        CareerApplication application = repository.save(new CareerApplication(
                posting.group(), posting.id(), posting.title(), posting.postedOn(), posting.deadline(), applicant,
                applicant.getFullName(), applicant.getEmail().strip().toLowerCase(), phone,
                request.message() == null || request.message().isBlank() ? null : request.message().strip(),
                file.getOriginalFilename(), storedUrl, file.getSize(), AttachmentPolicy.contentTypeOf(file.getOriginalFilename())));
        // 적성검사는 지금 바로 시작된다 (30분). 메일은 검사 결과가 나올 때 AptitudeTestService 가 보낸다
        testService.beginForNewApplication(application);
        return application.getId();
    }

    // 지원현황: 로그인한 회원 본인의 지원서 (최신순). 계정 연결이 없는 옛 지원서는 이메일로 찾는다
    @Transactional(readOnly = true)
    public List<MyApplicationResponse> listMine(Long userId) {
        String email = userRepository.findEmailById(userId)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        return repository.findMine(userId, email.strip().toLowerCase()).stream().map(MyApplicationResponse::from).toList();
    }

    public static final String NOT_MANAGER_MESSAGE = "채용 관리는 팀장과 관리자만 볼 수 있습니다.";
    public static final String OUT_OF_SCOPE_MESSAGE = "우리 팀 직군의 지원서만 다룰 수 있습니다.";

    // 채용 관리 범위: 관리자는 전체, 팀장은 자기 부서가 맡은 직군(CareerGroupDepartments), 그 밖에는 접근 불가
    @Transactional(readOnly = true)
    public CareerScope scopeFor(AuthenticatedUser user) {
        if (user == null) throw new AccessDeniedException(NOT_MANAGER_MESSAGE);
        if (user.isAdmin()) return CareerScope.ALL;
        if (!user.isManager()) throw new AccessDeniedException(NOT_MANAGER_MESSAGE);
        // 부서는 캐시에서 (요청마다 원격 DB 를 다시 읽지 않는다)
        String department = departmentLookup.departmentOf(user.userId());
        return new CareerScope(CareerGroupDepartments.groupsForDepartment(department));
    }

    // 상태를 고르지 않으면 적성검사를 통과한 지원서만 (검사 대기·불합격은 필터로 따로 본다). 최신순으로 한 페이지씩,
    // 그 페이지의 응시 결과를 한 번에 붙인다
    @Transactional(readOnly = true)
    public PageResponse<CareerApplicationResponse> list(CareerScope scope, ApplicationStatus status, int page, int size) {
        PageRequest pageable = PageRequest.of(Math.max(page, 0), size, Sort.by(Sort.Direction.DESC, "createdAt"));
        if (!scope.isAll() && scope.groups().isEmpty()) {
            return new PageResponse<>(List.of(), pageable.getPageNumber(), size, 0, 0);
        }
        Page<CareerApplication> rows;
        if (scope.isAll()) {
            rows = status == null ? repository.findAllByStatusNotIn(TEST_STAGE, pageable) : repository.findAllByStatus(status, pageable);
        } else {
            rows = status == null
                    ? repository.findAllByPostingGroupInAndStatusNotIn(scope.groups(), TEST_STAGE, pageable)
                    : repository.findAllByPostingGroupInAndStatus(scope.groups(), status, pageable);
        }
        Map<Long, AptitudeAttempt> attempts = rows.isEmpty() ? Map.of()
                : attemptRepository.findAllByApplicationIdIn(rows.getContent().stream().map(CareerApplication::getId).toList()).stream()
                        .collect(Collectors.toMap(a -> a.getApplication().getId(), Function.identity()));
        return PageResponse.from(rows, a -> CareerApplicationResponse.from(a, attempts.get(a.getId())));
    }

    // 알림 카드: 검토를 기다리는(접수 상태) 지원서 건수와 가장 최근 한 건. 없으면 건수만 세고 끝낸다
    @Transactional(readOnly = true)
    public CareerPendingSummary pendingSummary(CareerScope scope) {
        if (!scope.isAll() && scope.groups().isEmpty()) return CareerPendingSummary.NONE;
        long count = scope.isAll()
                ? repository.countByStatus(ApplicationStatus.RECEIVED)
                : repository.countByPostingGroupInAndStatus(scope.groups(), ApplicationStatus.RECEIVED);
        if (count == 0) return CareerPendingSummary.NONE;
        return (scope.isAll()
                ? repository.findFirstByStatusOrderByCreatedAtDesc(ApplicationStatus.RECEIVED)
                : repository.findFirstByPostingGroupInAndStatusOrderByCreatedAtDesc(scope.groups(), ApplicationStatus.RECEIVED))
                .map(a -> new CareerPendingSummary(count, a.getApplicantName(), a.getPostingTitle()))
                .orElse(CareerPendingSummary.NONE);
    }

    // 상태를 바꾼다. notify 가 참이고 합격/불합격이면 지원자에게 결과 메일을 보내고 보낸 시각을 남긴다
    // (같은 상태로 다시 부르며 notify 만 켜면 "나중에 메일 보내기"가 된다)
    @Transactional
    public CareerApplicationResponse changeStatus(CareerScope scope, Long id, ApplicationStatus status, boolean notify) {
        CareerApplication application = find(scope, id);
        // 적성검사 단계는 검사 결과로만 정해진다 (관리자가 넣거나 빼지 않는다)
        if (status.isTestStage() || application.getStatus().isTestStage()) {
            throw new IllegalArgumentException(TEST_STAGE_MESSAGE);
        }
        application.changeStatus(status);
        if (notify && (status == ApplicationStatus.ACCEPTED || status == ApplicationStatus.REJECTED)) {
            // 메일은 상태가 저장된 뒤에 보낸다 (저장이 실패했는데 결과 메일만 나가지 않게)
            String email = application.getApplicantEmail();
            String name = application.getApplicantName();
            String title = application.getPostingTitle();
            AfterTransaction.afterCommit(() -> mailer.sendResult(email, name, title, status));
            application.markNotified();
        }
        return CareerApplicationResponse.from(application, attemptRepository.findByApplicationId(id).orElse(null));
    }

    @Transactional(readOnly = true)
    public InquiryAttachmentDownload download(CareerScope scope, Long id) {
        CareerApplication application = find(scope, id);
        if (!application.hasResume()) throw new EntityNotFoundException(RESUME_PURGED_MESSAGE);
        return new InquiryAttachmentDownload(
                fileStorageService.load(application.getStoredUrl()), application.getOriginalFilename(), AttachmentPolicy.contentTypeOf(application.getOriginalFilename()));
    }

    // 지원서와 이력서 파일을 함께 지운다 (채용 관리의 삭제)
    @Transactional
    public void delete(CareerScope scope, Long id) {
        delete(find(scope, id).getId());
    }

    // 범위 검사 없이 지운다 (테스트 정리용). 파일은 지원서 삭제가 저장된 뒤에 지운다
    @Transactional
    public void delete(Long id) {
        CareerApplication application = find(id);
        repository.delete(application);
        String storedUrl = application.getStoredUrl();
        if (storedUrl != null) AfterTransaction.afterCommit(() -> deleteFileQuietly(storedUrl));
    }

    // 매일 새벽: 결과가 정해진 지 보관 기간이 지난 불합격·적성검사 탈락 지원서의 이력서 파일을 지운다 (지원 기록은 남긴다).
    // 파일은 기록이 저장된 뒤에 지운다
    @Transactional
    public int purgeExpiredResumes() {
        LocalDateTime now = LocalDateTime.now(clock);
        List<CareerApplication> due = repository.findResumesToPurge(RESUME_PURGEABLE, now.minusDays(resumeRetentionDays));
        for (CareerApplication application : due) {
            String storedUrl = application.getStoredUrl();
            application.purgeResume(now);
            AfterTransaction.afterCommit(() -> deleteFileQuietly(storedUrl));
        }
        if (!due.isEmpty()) log.info("보관 기간({}일)이 지난 지원서 {}건의 이력서 파일을 지웠습니다.", resumeRetentionDays, due.size());
        return due.size();
    }

    private void deleteFileQuietly(String storedUrl) {
        try {
            fileStorageService.delete(storedUrl);
        } catch (RuntimeException e) {
            log.warn("이력서 파일을 지우지 못했습니다: {}", storedUrl, e);
        }
    }

    // 답안 보기처럼 다른 서비스가 다루기 전에 범위를 확인한다
    @Transactional(readOnly = true)
    public void assertInScope(CareerScope scope, Long id) {
        find(scope, id);
    }

    private CareerApplication find(CareerScope scope, Long id) {
        CareerApplication application = find(id);
        if (!scope.allows(application.getPostingGroup())) throw new AccessDeniedException(OUT_OF_SCOPE_MESSAGE);
        return application;
    }

    private CareerApplication find(Long id) {
        return repository.findById(id).orElseThrow(() -> new EntityNotFoundException("지원서를 찾을 수 없습니다."));
    }
}
