package com.company.cms.domain.inquiry.service;

import com.company.cms.common.exception.TooManyRequestsException;
import com.company.cms.common.storage.AttachmentPolicy;
import com.company.cms.common.tx.AfterTransaction;
import com.company.cms.domain.inquiry.mail.InquiryMailer;
import com.company.cms.domain.user.service.SendRateLimiter;
import com.company.cms.common.storage.FileStorageService;
import com.company.cms.common.util.PhoneNumberFormatter;
import com.company.cms.domain.inquiry.dto.InquiryAttachmentDownload;
import com.company.cms.domain.inquiry.entity.Inquiry;
import com.company.cms.domain.inquiry.entity.InquiryAnswer;
import com.company.cms.domain.inquiry.entity.InquiryAttachment;
import com.company.cms.domain.inquiry.entity.InquiryStatus;
import com.company.cms.domain.inquiry.repository.InquiryAttachmentRepository;
import com.company.cms.domain.inquiry.repository.InquiryRepository;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.hibernate.Hibernate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class InquiryService {

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[\\w.+-]+@[\\w-]+\\.[A-Za-z]{2,}$");

    // 문의 하나에 붙일 수 있는 첨부 수 (화면의 첨부 칸도 같은 값)
    public static final int MAX_ATTACHMENTS = 5;
    public static final String TOO_MANY_MESSAGE = "문의 등록이 너무 잦습니다. 한 시간 뒤에 다시 시도해주세요.";

    private final InquiryRepository inquiryRepository;
    private final InquiryAttachmentRepository inquiryAttachmentRepository;
    private final UserRepository userRepository;
    private final FileStorageService fileStorageService;
    private final InquiryMailer mailer;

    // 한 계정이 한 시간에 등록할 수 있는 문의 수 (파일을 계속 올려 저장소를 채우지 못하게)
    @org.springframework.beans.factory.annotation.Value("${app.inquiries.max-per-user-per-hour:10}")
    private int maxPerUserPerHour = 10;
    private SendRateLimiter userLimiter;

    @jakarta.annotation.PostConstruct
    void initLimiter() {
        userLimiter = new SendRateLimiter(maxPerUserPerHour, java.time.Duration.ofHours(1));
    }

    @Transactional
    public Long createInquiry(
            String inquirerName, String email, String phone, String subject, String message,
            List<MultipartFile> files, Long submittedByUserId) {
        if (!EMAIL_PATTERN.matcher(email).matches()) {
            throw new IllegalArgumentException("이메일 형식이 올바르지 않습니다.");
        }

        // 첨부는 저장소에 올리기 전에 모두 확인한다 (뒤 파일이 잘못돼 접수가 취소될 때 앞 파일만 남지 않게)
        List<MultipartFile> attachments = files == null ? List.of() : files.stream().filter(f -> f != null && !f.isEmpty()).toList();
        if (attachments.size() > MAX_ATTACHMENTS) {
            throw new IllegalArgumentException("첨부파일은 " + MAX_ATTACHMENTS + "개까지 올릴 수 있습니다.");
        }
        attachments.forEach(AttachmentPolicy::validate);

        User submittedByUser = userRepository.findById(submittedByUserId)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        // 실제로 저장하는 요청만 센다 (형식 오류 안내를 몇 번 받았다고 막히지 않게)
        if (!userLimiter.tryAcquire("user:" + submittedByUserId)) {
            throw new TooManyRequestsException(TOO_MANY_MESSAGE);
        }

        Inquiry inquiry = Inquiry.builder()
                .inquirerName(inquirerName)
                .email(email)
                .phone(PhoneNumberFormatter.normalize(phone))
                .subject(subject)
                .message(message)
                .submittedByUser(submittedByUser)
                .build();
        inquiryRepository.save(inquiry);

        for (MultipartFile file : attachments) {
            inquiryAttachmentRepository.save(buildAttachment(inquiry, file));
        }

        return inquiry.getId();
    }

    private InquiryAttachment buildAttachment(Inquiry inquiry, MultipartFile file) {
        String storedUrl = fileStorageService.store(file);
        // 접수가 끝내 저장되지 않으면 방금 올린 파일을 지운다
        AfterTransaction.afterRollback(() -> deleteFileQuietly(storedUrl));

        return InquiryAttachment.builder()
                .inquiry(inquiry)
                .originalFilename(file.getOriginalFilename())
                .storedUrl(storedUrl)
                .fileSize(file.getSize())
                .contentType(com.company.cms.common.storage.AttachmentPolicy.contentTypeOf(file.getOriginalFilename()))
                .build();
    }

    public Inquiry getInquiry(Long inquiryId) {
        Inquiry inquiry = inquiryRepository.findByIdWithDetails(inquiryId)
                .orElseThrow(() -> new EntityNotFoundException("문의를 찾을 수 없습니다."));
        Hibernate.initialize(inquiry.getAttachments());
        return inquiry;
    }

    // 첨부파일은 그 문의를 등록한 본인이거나 직원/관리자만 다운로드할 수 있다.
    // 다른 회원이 남의 문의에 달린 첨부파일을 마음대로 받을 수 없도록 막는다.
    public InquiryAttachmentDownload downloadAttachment(Long attachmentId, Long requesterId, boolean isEmployee) {
        InquiryAttachment attachment = inquiryAttachmentRepository.findById(attachmentId)
                .orElseThrow(() -> new EntityNotFoundException("첨부파일을 찾을 수 없습니다."));
        if (!isEmployee && !attachment.getInquiry().isSubmittedBy(requesterId)) {
            throw new AccessDeniedException("본인이 등록한 문의의 첨부파일만 다운로드할 수 있습니다.");
        }
        return new InquiryAttachmentDownload(
                fileStorageService.load(attachment.getStoredUrl()),
                attachment.getOriginalFilename(),
                com.company.cms.common.storage.AttachmentPolicy.contentTypeOf(attachment.getOriginalFilename()));
    }

    public static final int DEFAULT_PAGE_SIZE = 10;
    public static final int MAX_PAGE_SIZE = 50;

    // 문의 목록은 최신순으로 page(0부터)·size 만큼만 읽는다. size 는 상한을 둬 한 번에 전부 긁어가지 못하게 한다.
    public Page<Inquiry> listInquiries(InquiryStatus status, int page, int size) {
        Pageable pageable = PageRequest.of(
                Math.max(page, 0),
                Math.clamp(size, 1, MAX_PAGE_SIZE),
                Sort.by(Sort.Direction.DESC, "createdAt"));
        return status == null ? inquiryRepository.findPage(pageable) : inquiryRepository.findPageByStatus(status, pageable);
    }

    public List<Inquiry> listMyAssignedInquiries(Long employeeId) {
        return inquiryRepository.findByAssignedUserId(employeeId);
    }

    // 로그인한 회원 본인이 제출한 문의 내역. submittedByUser FK를 우선 기준으로 삼고,
    // 로그인 필수 정책 이전에 등록된(submittedByUser가 없는) 과거 문의만 이메일로 보조 매칭한다.
    // 사용자 행 전체가 아니라 이메일만 읽는다 (문의 버튼 배지가 화면마다 부르던 경로)
    public List<Inquiry> listMyInquiries(Long userId, InquiryStatus status) {
        String email = userRepository.findEmailById(userId)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        return status == null
                ? inquiryRepository.findMine(userId, email)
                : inquiryRepository.findMineByStatus(userId, email, status);
    }

    @Transactional
    public void updateInquiry(
            Long inquiryId, Long requesterId, String inquirerName, String email, String phone, String subject, String message) {
        if (!EMAIL_PATTERN.matcher(email).matches()) {
            throw new IllegalArgumentException("이메일 형식이 올바르지 않습니다.");
        }

        Inquiry inquiry = inquiryRepository.findById(inquiryId)
                .orElseThrow(() -> new EntityNotFoundException("문의를 찾을 수 없습니다."));
        assertOwner(inquiry, requesterId);

        // 연락처는 회원 전화번호와 같은 규칙("010-1234-5678")으로 저장한다
        inquiry.update(inquirerName, email, PhoneNumberFormatter.normalize(phone), subject, message);
    }

    @Transactional
    public void deleteInquiry(Long inquiryId, Long requesterId, boolean isAdmin) {
        Inquiry inquiry = inquiryRepository.findById(inquiryId)
                .orElseThrow(() -> new EntityNotFoundException("문의를 찾을 수 없습니다."));
        if (!isAdmin) {
            assertOwner(inquiry, requesterId);
        }

        // 파일은 문의 삭제가 저장된 뒤에 지운다 (삭제가 되돌려졌는데 파일만 사라지지 않게)
        List<String> storedUrls = inquiry.getAttachments().stream().map(InquiryAttachment::getStoredUrl).toList();
        inquiryRepository.delete(inquiry);
        AfterTransaction.afterCommit(() -> storedUrls.forEach(this::deleteFileQuietly));
    }

    // 관리자는 이 검사를 거치지 않고 완료된 문의도 삭제할 수 있다(deleteInquiry에서 isAdmin이면
    // assertOwner 자체를 호출하지 않음). 여기서 막는 대상은 "작성자 본인"의 수정·삭제 권한이다.
    private void assertOwner(Inquiry inquiry, Long requesterId) {
        if (!inquiry.isSubmittedBy(requesterId)) {
            throw new AccessDeniedException("본인이 등록한 문의만 수정·삭제할 수 있습니다.");
        }
        if (inquiry.getStatus() == InquiryStatus.COMPLETED) {
            throw new AccessDeniedException("처리 완료된 문의는 수정·삭제할 수 없습니다.");
        }
    }

    @Transactional
    public void answerInquiry(Long inquiryId, Long authorId, boolean isEmployee, String answerContent) {
        if (!isEmployee) {
            throw new AccessDeniedException("직원 전용 기능입니다.");
        }

        Inquiry inquiry = inquiryRepository.findById(inquiryId)
                .orElseThrow(() -> new EntityNotFoundException("문의를 찾을 수 없습니다."));
        User author = userRepository.findById(authorId)
                .orElseThrow(() -> new EntityNotFoundException("작성자를 찾을 수 없습니다."));

        InquiryAnswer answer = InquiryAnswer.builder()
                .inquiry(inquiry)
                .author(author)
                .answerContent(answerContent)
                .build();

        inquiry.addAnswer(answer);
        // 고객에게 답변이 등록됐다고 알린다 (답변이 저장된 뒤에). 사이트의 문의 버튼 배지와 함께 쓴다
        String to = inquiry.getEmail();
        String name = inquiry.getInquirerName();
        String subject = inquiry.getSubject();
        Long id = inquiry.getId();
        AfterTransaction.afterCommit(() -> mailer.sendAnswered(to, name, subject, id));
    }

    private void deleteFileQuietly(String storedUrl) {
        try {
            fileStorageService.delete(storedUrl);
        } catch (RuntimeException e) {
            log.warn("문의 첨부 파일을 지우지 못했습니다: {}", storedUrl, e);
        }
    }

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(InquiryService.class);
}
