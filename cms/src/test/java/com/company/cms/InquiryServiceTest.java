package com.company.cms;

import com.company.cms.domain.inquiry.entity.Inquiry;
import com.company.cms.domain.inquiry.entity.InquiryStatus;
import com.company.cms.domain.inquiry.repository.InquiryRepository;
import com.company.cms.domain.inquiry.service.InquiryService;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.access.AccessDeniedException;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class InquiryServiceTest {

    @Autowired
    private InquiryService inquiryService;
    @Autowired
    private InquiryRepository inquiryRepository;
    @Autowired
    private UserRepository userRepository;

    private User employee;
    private final List<Long> createdInquiryIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        employee = userRepository.save(User.builder()
                .username("inquiry_test_employee")
                .passwordHash("hash")
                .fullName("담당사원")
                .email("inquiry_test_employee@example.com")
                .department("고객지원")
                .build());
    }

    @AfterEach
    void tearDown() {
        createdInquiryIds.forEach(inquiryRepository::deleteById);
        createdInquiryIds.clear();
        userRepository.delete(employee);
    }

    @Test
    void 문의_등록하면_PENDING_상태로_생성된다() {
        Long id = createInquiry();

        Inquiry inquiry = inquiryService.getInquiry(id);

        assertEquals(InquiryStatus.PENDING, inquiry.getStatus());
    }

    @Test
    void 이메일_형식이_틀리면_등록되지_않는다() {
        assertThrows(IllegalArgumentException.class, () ->
                inquiryService.createInquiry("고객", "not-an-email", "010-1234-5678", "제목", "내용"));
    }

    @Test
    void 관리자가_배정하면_IN_PROGRESS로_전환된다() {
        Long id = createInquiry();

        inquiryService.assignInquiry(id, employee.getId(), true);

        Inquiry inquiry = inquiryService.getInquiry(id);
        assertEquals(InquiryStatus.IN_PROGRESS, inquiry.getStatus());
        assertEquals(employee.getId(), inquiry.getAssignedUser().getId());
    }

    @Test
    void 관리자가_아니면_배정할_수_없다() {
        Long id = createInquiry();

        assertThrows(AccessDeniedException.class, () ->
                inquiryService.assignInquiry(id, employee.getId(), false));
    }

    @Test
    void 배정_없이_바로_답변하면_답변자가_담당자가_되고_완료된다() {
        Long id = createInquiry();

        inquiryService.answerInquiry(id, employee.getId(), "답변 내용입니다.");

        Inquiry inquiry = inquiryService.getInquiry(id);
        assertEquals(InquiryStatus.COMPLETED, inquiry.getStatus());
        assertEquals(employee.getId(), inquiry.getAssignedUser().getId());
        assertEquals(1, inquiry.getAnswers().size());
    }

    @Test
    void 배정된_사원이_답변하면_완료되고_담당자는_유지된다() {
        Long id = createInquiry();
        inquiryService.assignInquiry(id, employee.getId(), true);

        inquiryService.answerInquiry(id, employee.getId(), "답변 내용입니다.");

        Inquiry inquiry = inquiryService.getInquiry(id);
        assertEquals(InquiryStatus.COMPLETED, inquiry.getStatus());
        assertEquals(employee.getId(), inquiry.getAssignedUser().getId());
    }

    @Test
    void 완료된_문의에_추가_답변을_달아도_예외없이_유지된다() {
        Long id = createInquiry();
        inquiryService.answerInquiry(id, employee.getId(), "1차 답변");

        inquiryService.answerInquiry(id, employee.getId(), "2차 답변(보완)");

        Inquiry inquiry = inquiryService.getInquiry(id);
        assertEquals(InquiryStatus.COMPLETED, inquiry.getStatus());
        assertEquals(2, inquiry.getAnswers().size());
    }

    @Test
    void 상태로_문의_목록을_필터링할_수_있다() {
        Long pendingId = createInquiry();
        Long assignedId = createInquiry();
        inquiryService.assignInquiry(assignedId, employee.getId(), true);

        List<Inquiry> pendingList = inquiryService.listInquiries(InquiryStatus.PENDING);

        assertTrue(pendingList.stream().anyMatch(i -> i.getId().equals(pendingId)));
        assertTrue(pendingList.stream().noneMatch(i -> i.getId().equals(assignedId)));
    }

    @Test
    void 내_담당_문의_목록을_조회할_수_있다() {
        Long id = createInquiry();
        inquiryService.assignInquiry(id, employee.getId(), true);

        List<Inquiry> myInquiries = inquiryService.listMyAssignedInquiries(employee.getId());

        assertTrue(myInquiries.stream().anyMatch(i -> i.getId().equals(id)));
    }

    private Long createInquiry() {
        Long id = inquiryService.createInquiry("고객", "customer@example.com", "010-1234-5678", "제목", "내용");
        createdInquiryIds.add(id);
        return id;
    }
}
