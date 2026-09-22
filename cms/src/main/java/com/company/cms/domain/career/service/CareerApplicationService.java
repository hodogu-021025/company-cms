package com.company.cms.domain.career.service;

import com.company.cms.common.exception.TooManyRequestsException;
import com.company.cms.common.storage.AttachmentPolicy;
import com.company.cms.common.storage.FileStorageService;
import com.company.cms.common.util.PhoneNumberFormatter;
import com.company.cms.domain.career.dto.CareerApplicationRequest;
import com.company.cms.domain.career.dto.CareerApplicationResponse;
import com.company.cms.domain.career.dto.MyApplicationResponse;
import com.company.cms.domain.career.entity.ApplicationStatus;
import com.company.cms.domain.career.entity.CareerApplication;
import com.company.cms.domain.career.mail.CareerMailer;
import com.company.cms.domain.career.repository.CareerApplicationRepository;
import com.company.cms.domain.inquiry.dto.InquiryAttachmentDownload;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.service.SendRateLimiter;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Duration;
import java.util.List;
import java.util.Set;

// 채용 지원서: 로그인한 회원이 이력서 파일과 함께 접수하고, 관리자가 목록을 보고 상태를 바꾸며 파일을 받는다.
// 지원자 이름·이메일·연락처는 화면에서 받지 않고 계정에서 가져온다 (결과는 연락처로 전화 안내)
@Service
public class CareerApplicationService {

    // 이력서로 받는 문서 형식. 게시글·문의 첨부 정책(AttachmentPolicy)과 달리 사진은 받지 않고 한글 문서를 받는다
    static final Set<String> RESUME_EXTENSIONS = Set.of("pdf", "doc", "docx", "hwp", "hwpx", "pptx", "zip");
    public static final String FILE_REQUIRED_MESSAGE = "이력서 파일을 첨부해주세요.";
    public static final String FILE_TYPE_MESSAGE = "이력서는 pdf, doc, docx, hwp, hwpx, pptx, zip 파일만 받습니다.";
    public static final String PHONE_REQUIRED_MESSAGE = "결과를 안내할 연락처가 계정에 없습니다. 마이페이지에서 연락처를 등록해주세요.";

    private final CareerApplicationRepository repository;
    private final UserRepository userRepository;
    private final FileStorageService fileStorageService;
    private final SendRateLimiter ipLimiter;
    private final CareerMailer mailer;

    public CareerApplicationService(CareerApplicationRepository repository, UserRepository userRepository, FileStorageService fileStorageService,
                                    CareerMailer mailer, @Value("${app.careers.max-applications-per-ip-per-hour:5}") int maxPerIpPerHour) {
        this.repository = repository;
        this.userRepository = userRepository;
        this.fileStorageService = fileStorageService;
        this.mailer = mailer;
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
        // 같은 곳에서 파일을 계속 올려 저장소를 채우는 것을 막는다
        if (!ipLimiter.tryAcquire(clientIp)) {
            throw new TooManyRequestsException("지원서 접수가 너무 잦습니다. 한 시간 뒤에 다시 시도해주세요.");
        }
        String phone = PhoneNumberFormatter.normalize(applicant.getPhoneNumber());
        String storedUrl = fileStorageService.store(file);
        CareerApplication application = repository.save(new CareerApplication(
                request.postingGroup(), request.postingId(), request.postingTitle().strip(), applicant,
                applicant.getFullName(), applicant.getEmail().strip().toLowerCase(), phone,
                request.message() == null || request.message().isBlank() ? null : request.message().strip(),
                file.getOriginalFilename(), storedUrl, file.getSize(), file.getContentType()));
        // 접수 확인 메일 (비동기라 접수 응답을 기다리게 하지 않는다)
        mailer.sendReceived(application.getApplicantEmail(), application.getApplicantName(), application.getPostingTitle());
        return application.getId();
    }

    // 지원현황: 로그인한 회원 본인의 지원서 (최신순). 계정 연결이 없는 옛 지원서는 이메일로 찾는다
    @Transactional(readOnly = true)
    public List<MyApplicationResponse> listMine(Long userId) {
        String email = userRepository.findEmailById(userId)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        return repository.findMine(userId, email.strip().toLowerCase()).stream().map(MyApplicationResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<CareerApplicationResponse> list(ApplicationStatus status) {
        List<CareerApplication> rows = status == null
                ? repository.findAllByOrderByCreatedAtDesc()
                : repository.findAllByStatusOrderByCreatedAtDesc(status);
        return rows.stream().map(CareerApplicationResponse::from).toList();
    }

    // 상태를 바꾼다. notify 가 참이고 합격/불합격이면 지원자에게 결과 메일을 보내고 보낸 시각을 남긴다
    // (같은 상태로 다시 부르며 notify 만 켜면 "나중에 메일 보내기"가 된다)
    @Transactional
    public CareerApplicationResponse changeStatus(Long id, ApplicationStatus status, boolean notify) {
        CareerApplication application = find(id);
        application.changeStatus(status);
        if (notify && (status == ApplicationStatus.ACCEPTED || status == ApplicationStatus.REJECTED)) {
            mailer.sendResult(application.getApplicantEmail(), application.getApplicantName(), application.getPostingTitle(), status);
            application.markNotified();
        }
        return CareerApplicationResponse.from(application);
    }

    @Transactional(readOnly = true)
    public InquiryAttachmentDownload download(Long id) {
        CareerApplication application = find(id);
        return new InquiryAttachmentDownload(
                fileStorageService.load(application.getStoredUrl()), application.getOriginalFilename(), application.getContentType());
    }

    // 지원서와 이력서 파일을 함께 지운다 (테스트 정리와 관리자 삭제용)
    @Transactional
    public void delete(Long id) {
        CareerApplication application = find(id);
        repository.delete(application);
        fileStorageService.delete(application.getStoredUrl());
    }

    private CareerApplication find(Long id) {
        return repository.findById(id).orElseThrow(() -> new EntityNotFoundException("지원서를 찾을 수 없습니다."));
    }
}
