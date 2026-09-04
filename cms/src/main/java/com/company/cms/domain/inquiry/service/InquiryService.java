package com.company.cms.domain.inquiry.service;

import com.company.cms.domain.inquiry.entity.Inquiry;
import com.company.cms.domain.inquiry.entity.InquiryAnswer;
import com.company.cms.domain.inquiry.entity.InquiryStatus;
import com.company.cms.domain.inquiry.repository.InquiryRepository;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class InquiryService {

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[\\w.+-]+@[\\w-]+\\.[A-Za-z]{2,}$");

    private final InquiryRepository inquiryRepository;
    private final UserRepository userRepository;

    @Transactional
    public Long createInquiry(String inquirerName, String email, String phone, String subject, String message) {
        if (!EMAIL_PATTERN.matcher(email).matches()) {
            throw new IllegalArgumentException("이메일 형식이 올바르지 않습니다.");
        }

        Inquiry inquiry = Inquiry.builder()
                .inquirerName(inquirerName)
                .email(email)
                .phone(phone)
                .subject(subject)
                .message(message)
                .build();

        return inquiryRepository.save(inquiry).getId();
    }

    public Inquiry getInquiry(Long inquiryId) {
        return inquiryRepository.findByIdWithDetails(inquiryId)
                .orElseThrow(() -> new EntityNotFoundException("문의를 찾을 수 없습니다."));
    }

    public List<Inquiry> listInquiries(InquiryStatus status) {
        return status == null ? inquiryRepository.findAll() : inquiryRepository.findByStatus(status);
    }

    public List<Inquiry> listMyAssignedInquiries(Long employeeId) {
        return inquiryRepository.findByAssignedUserId(employeeId);
    }

    @Transactional
    public void assignInquiry(Long inquiryId, Long employeeId, boolean isAdmin) {
        assertAdmin(isAdmin);
        Inquiry inquiry = inquiryRepository.findById(inquiryId)
                .orElseThrow(() -> new EntityNotFoundException("문의를 찾을 수 없습니다."));
        User employee = userRepository.findById(employeeId)
                .orElseThrow(() -> new EntityNotFoundException("담당자를 찾을 수 없습니다."));

        inquiry.assignUser(employee);
    }

    @Transactional
    public void answerInquiry(Long inquiryId, Long authorId, String answerContent) {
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
    }

    private void assertAdmin(boolean isAdmin) {
        if (!isAdmin) {
            throw new AccessDeniedException("관리자 전용 기능입니다.");
        }
    }
}
