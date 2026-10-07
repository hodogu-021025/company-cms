package com.company.cms.domain.user.service;

import com.company.cms.common.util.PhoneNumberFormatter;
import com.company.cms.domain.inquiry.repository.InquiryAnswerRepository;
import com.company.cms.domain.inquiry.repository.InquiryRepository;
import com.company.cms.domain.post.repository.PostRepository;
import com.company.cms.domain.stream.service.IntranetStreamRegistry;
import com.company.cms.domain.user.dto.UserProfile;
import com.company.cms.domain.user.dto.UserSummary;
import com.company.cms.domain.user.entity.Role;
import com.company.cms.domain.user.entity.RoleTier;
import com.company.cms.domain.user.entity.BillingCycle;
import com.company.cms.domain.user.entity.SubscriptionPlan;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.entity.UserRoleId;
import com.company.cms.domain.user.repository.RoleRepository;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserService {


    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final UserRoleRepository userRoleRepository;
    private final PasswordEncoder passwordEncoder;
    private final UserSecurityStateService userSecurityStateService;
    private final org.springframework.context.ApplicationEventPublisher eventPublisher;
    private final PostRepository postRepository;
    private final InquiryRepository inquiryRepository;
    private final InquiryAnswerRepository inquiryAnswerRepository;
    private final IntranetStreamRegistry streamRegistry;
    private final EmailVerificationService emailVerificationService;
    private final LoginThrottle loginThrottle;
    private final UserDepartmentLookup departmentLookup;
    private final RefreshTokenService refreshTokenService;
    // 계정을 지우거나 직원 이상으로 바꿀 때 구독을 끝내고 남은 기간을 환불한다
    private final com.company.cms.domain.billing.BillingService billingService;
    private final com.company.cms.domain.user.mail.VerificationMailer verificationMailer;
    // 계정을 지우면 DB 가 함께 지우는 기록들 (있으면 지우지 않고 잠근다)
    private final com.company.cms.domain.attendance.repository.AttendanceRecordRepository attendanceRecordRepository;
    private final com.company.cms.domain.attendance.repository.AttendanceCorrectionRepository attendanceCorrectionRepository;
    private final com.company.cms.domain.leave.repository.LeaveRequestRepository leaveRequestRepository;
    private final com.company.cms.domain.post.repository.PostCommentRepository postCommentRepository;
    private final com.company.cms.domain.approval.repository.ApprovalDocumentRepository approvalDocumentRepository;
    private final com.company.cms.domain.career.service.CareerApplicationService careerApplicationService;

    public static final String BOT_MANAGED_MESSAGE = "알림 봇 계정은 관리할 수 없습니다.";
    public static final String SELF_ADMIN_REVOKE_MESSAGE = "자신의 관리자 권한은 회수할 수 없습니다. 다른 관리자에게 요청해주세요.";
    public static final String HAS_RECORDS_MESSAGE = "작성한 글·답변·댓글, 근태·휴가 기록이나 결재 문서가 있는 계정은 삭제할 수 없습니다. 퇴사 처리는 잠금을 사용하세요.";

    // 관리자가 아니어도(비회원 신분에서) 스스로 가입하는 경로. 항상 MEMBER 권한만 부여한다 -
    // 직원·팀장·관리자도 먼저 이렇게 가입하고, 관리자가 계정 관리에서 권한을 부여한다.
    @Transactional
    public Long signup(String username, String rawPassword, String fullName, String phoneNumber, String email, String emailVerificationToken) {
        if (rawPassword == null || rawPassword.length() < 8) {
            throw new IllegalArgumentException("비밀번호는 8자 이상이어야 합니다.");
        }
        // 인증코드를 맞힌 이메일만 가입할 수 있다. 토큰은 여기서 한 번 쓰고 지워진다 (아래 검사에 걸려 되돌려지면 토큰은 남는다).
        // 아이디·이메일 중복은 인증을 통과한 뒤에 본다 — 먼저 보면 가짜 토큰으로도(횟수 제한 없이) 그 아이디나 이메일이
        // 가입돼 있는지 알아낼 수 있었다
        String normalizedEmail = EmailVerificationService.normalize(email);
        emailVerificationService.consume(normalizedEmail, emailVerificationToken);
        if (userRepository.existsByUsername(username)) {
            throw new IllegalArgumentException("이미 사용 중인 아이디입니다: " + username);
        }
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new IllegalArgumentException("이미 사용 중인 이메일입니다: " + normalizedEmail);
        }

        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(rawPassword))
                .fullName(fullName)
                .phoneNumber(PhoneNumberFormatter.normalize(phoneNumber))
                .email(normalizedEmail)
                .build();
        // 가입은 이메일 인증을 통과해야만 하므로 가입 시각이 곧 인증 시각이다
        user.markEmailVerified(java.time.LocalDateTime.now());
        try {
            // 같은 아이디·이메일로 동시에 가입하면 위 검사를 둘 다 통과할 수 있다. DB 고유 제약에 걸리면 500 대신 안내한다
            userRepository.saveAndFlush(user);
        } catch (org.springframework.dao.DataIntegrityViolationException e) {
            throw new IllegalArgumentException("이미 사용 중인 아이디 또는 이메일입니다.");
        }

        userRoleRepository.save(new UserRole(user, findRole("ROLE_MEMBER")));

        return user.getId();
    }


    public boolean isSubscribed(Long userId) {
        return findUser(userId).isSubscribed();
    }

    public UserProfile getProfile(Long userId) {
        User user = findUser(userId);
        return new UserProfile(
                user.getFullName(), user.getEmail(), user.getPhoneNumber(), user.getPlan(), user.getBillingCycle(), user.getSubscribedAt(), user.getSubscriptionEndsAt(), user.getDepartment());
    }

    // 본인 정보 수정. 이메일은 unique 컬럼이라, 다른 사람이 쓰는 주소로 바꾸려 하면 DB 제약 오류(500) 대신
    // 가입 때와 같은 문구의 400 으로 돌려준다. 자기 이메일 그대로 저장하는 경우는 중복으로 보지 않는다.
    // 다른 주소로 바꿀 때는 가입과 같은 이메일 인증을 거쳐야 한다 (새 주소로 받은 코드 → 토큰). 토큰은 한 번만 쓰인다
    @Transactional
    // 이메일을 바꿀 때는 현재 비밀번호도 확인한다 — 로그인된 화면을 잠깐 가로챈 사람이 이메일을 바꾼 뒤
    // 비밀번호 재설정으로 계정을 빼앗지 못하게. 바뀌면 옛 주소로 알림을 보낸다
    public void updateProfile(Long userId, String fullName, String email, String phoneNumber, String emailVerificationToken, String currentPassword) {
        User user = findUser(userId);
        String normalizedEmail = EmailVerificationService.normalize(email);
        String oldEmail = user.getEmail();
        boolean emailChanged = !normalizedEmail.equalsIgnoreCase(oldEmail);
        if (emailChanged) {
            // 틀린 횟수는 사용자마다 센다 (5번 틀리면 15분 막힘, LoginThrottle.recheckPassword)
            if (!loginThrottle.recheckPassword(userId, () -> currentPassword != null && passwordEncoder.matches(currentPassword, user.getPasswordHash()))) {
                throw new IllegalArgumentException("이메일을 바꾸려면 현재 비밀번호를 정확히 입력해주세요.");
            }
            // 중복은 인증을 통과한 뒤에 본다 (가짜 토큰으로 다른 사람의 가입 여부를 알아낼 수 없게)
            emailVerificationService.consume(normalizedEmail, emailVerificationToken);
            if (userRepository.existsByEmail(normalizedEmail)) {
                throw new IllegalArgumentException("이미 사용 중인 이메일입니다: " + normalizedEmail);
            }
            notifyEmailChangedAfterCommit(oldEmail, normalizedEmail);
        }
        // 전화번호는 입력 방식과 상관없이 "010-1234-5678" 형태로 저장한다 (PhoneNumberFormatter 참고)
        user.updateProfile(fullName.trim(), normalizedEmail, PhoneNumberFormatter.normalize(phoneNumber));
        // 새 주소로 받은 코드를 맞혀야 바뀌므로, 바뀐 주소는 인증된 주소다
        if (emailChanged) {
            user.markEmailVerified(java.time.LocalDateTime.now());
        }
    }

    private void notifyEmailChangedAfterCommit(String oldEmail, String newEmail) {
        Runnable send = () -> verificationMailer.sendEmailChanged(oldEmail, newEmail);
        if (org.springframework.transaction.support.TransactionSynchronizationManager.isSynchronizationActive()) {
            org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                    new org.springframework.transaction.support.TransactionSynchronization() {
                        @Override
                        public void afterCommit() {
                            send.run();
                        }
                    });
        } else {
            send.run();
        }
    }

    public List<UserSummary> listUsers(boolean isAdmin) {
        assertAdmin(isAdmin);
        // 알림 봇(starbot)은 사람이 아니라 목록에서 뺀다
        return userRepository.findAllWithRoles().stream()
                .filter(user -> !com.company.cms.domain.messenger.service.MessengerService.BOT_USERNAME.equals(user.getUsername()))
                .map(UserSummary::from).toList();
    }

    // 계정 관리의 권한 등급 변경 (회원 < 직원 < 팀장 < 관리자). 등급이 정한 직원 계열 권한만 남기고 나머지는 한 트랜잭션에서 맞춘다.
    // requesterId: 요청한 관리자. 자기 관리자 권한은 내릴 수 없다 (관리자가 아무도 남지 않는 일을 막는다.
    // 다른 관리자를 내리거나 잠그는 것은 요청한 관리자가 남으므로 괜찮다). 바꾸기 전 등급을 돌려준다 (관리 기록용)
    @Transactional
    public RoleTier changeTier(Long userId, RoleTier tier, boolean isAdmin, Long requesterId) {
        assertAdmin(isAdmin);
        User user = findManagedUser(userId);
        List<String> current = userRoleRepository.findRoleNamesByUserId(userId);
        RoleTier before = RoleTier.of(current);
        // 팀장 권한이 빠지면 그 부서의 팀장 결재가 멈출 수 있어 커밋 뒤 관리자에게 넘긴다
        if (current.contains("ROLE_MANAGER") && !tier.staffRoles().contains("ROLE_MANAGER") && user.getDepartment() != null) {
            eventPublisher.publishEvent(new com.company.cms.domain.approval.service.LeadLeftEvent(user.getDepartment()));
        }
        if (before == tier) {
            throw new IllegalArgumentException("이미 " + tier.label() + " 권한입니다.");
        }
        if (before == RoleTier.ADMIN && userId.equals(requesterId)) {
            throw new IllegalArgumentException(SELF_ADMIN_REVOKE_MESSAGE);
        }

        for (String roleName : RoleTier.STAFF_ROLES) {
            boolean has = current.contains(roleName);
            boolean wanted = tier.staffRoles().contains(roleName);
            if (has && !wanted) {
                userRoleRepository.deleteById(new UserRoleId(userId, findRole(roleName).getId()));
            } else if (!has && wanted) {
                userRoleRepository.save(new UserRole(user, findRole(roleName)));
            }
        }
        // 회원으로 내릴 때 가입 권한(회원)이 없던 계정이면 붙여 둔다 (권한이 하나도 없는 계정이 되지 않게)
        if (tier == RoleTier.MEMBER && !current.contains("ROLE_MEMBER")) {
            userRoleRepository.save(new UserRole(user, findRole("ROLE_MEMBER")));
        }
        // 직원 이상은 구독 없이 모든 기능을 쓰고 스스로 해지할 수도 없다. 구독 중이던 회원이면 남은 기간을 환불하고 끝낸다
        // (남겨 두면 자동 갱신 결제가 계속 쌓였다)
        if (tier != RoleTier.MEMBER) {
            billingService.endSubscription(userId, com.company.cms.domain.billing.Payment.Reason.ADMIN);
        }
        // 바뀐 권한이 토큰 만료(30분)를 기다리지 않고 다음 요청부터 바로 반영되게 (필터는 캐시된 지금 권한을 쓴다)
        userSecurityStateService.evict(userId);

        if (tier == RoleTier.MEMBER) {
            // 인트라넷 권한이 없어졌으니 실시간 연결을 닫고, 부서도 비운다. 남겨 두면 조직도에는 안 보이면서
            // 부서 인원으로 잡혀 그 부서를 지울 수 없었다
            closeStreamsAfterCommit(userId);
            if (user.getDepartment() != null) {
                user.changeDepartment(null);
                departmentLookup.evictAfterCommit(userId);
            }
        }
        return before;
    }

    // 관리자가 계정을 명시적으로 잠근다. 잠기면 로그인이 막히고, 이미 발급된 토큰도 보안 상태 캐시를 비워 즉시 거부된다.
    // 자기 자신을 잠그면 관리자 전원이 잠기는 사고로 이어질 수 있어 막는다.
    @Transactional
    public void lockUser(Long userId, Long requesterId, boolean isAdmin) {
        assertAdmin(isAdmin);
        if (userId.equals(requesterId)) {
            throw new IllegalArgumentException("자신의 계정은 잠글 수 없습니다.");
        }
        User locked = findManagedUser(userId);
        locked.lock();
        // 잠긴 팀장은 결재할 수 없어 그 부서의 팀장 결재를 커밋 뒤 관리자에게 넘긴다
        if (locked.getDepartment() != null && userRoleRepository.existsByUser_IdAndRole_RoleNameIn(userId, List.of("ROLE_MANAGER"))) {
            eventPublisher.publishEvent(new com.company.cms.domain.approval.service.LeadLeftEvent(locked.getDepartment()));
        }
        userSecurityStateService.evict(userId);
        refreshTokenService.revokeAllForUser(userId);
        closeStreamsAfterCommit(userId);
    }

    // 관리자가 계정을 완전히 삭제한다. 자기 자신은 안 되고, 게시글·문의 답변의 작성자로 남아 있는 계정은
    // 그 글들이 고아가 되므로 삭제 대신 잠금을 쓰게 안내한다. 그 계정이 남긴 문의는 남기되 사람 연결만 끊는다.
    @Transactional
    public void deleteUser(Long userId, Long requesterId, boolean isAdmin) {
        assertAdmin(isAdmin);
        if (userId.equals(requesterId)) {
            throw new IllegalArgumentException("자신의 계정은 삭제할 수 없습니다.");
        }
        User user = findManagedUser(userId);
        // 계정을 지우면 DB 가 근태·휴가·정정·댓글 기록을 함께 지운다. 그런 기록이 있으면 지우지 않고 잠근다 (퇴사 처리 = 잠금)
        if (hasRecords(userId)) {
            throw new IllegalArgumentException(HAS_RECORDS_MESSAGE);
        }
        removeUser(user, com.company.cms.domain.billing.Payment.Reason.ADMIN);
    }

    private boolean hasRecords(Long userId) {
        return postRepository.existsByAuthorId(userId) || inquiryAnswerRepository.existsByAuthorId(userId)
                || postCommentRepository.existsByAuthorId(userId) || attendanceRecordRepository.existsByUserId(userId)
                || leaveRequestRepository.existsByUserId(userId) || attendanceCorrectionRepository.existsByUserId(userId)
                || approvalDocumentRepository.existsByDrafterId(userId);
    }

    // 관리 대상 계정. 알림 봇은 관리하지 않는다 (지우거나 잠그면 휴가·정정 알림이 끊긴다)
    private User findManagedUser(Long userId) {
        User user = findUser(userId);
        if (com.company.cms.domain.messenger.service.MessengerService.BOT_USERNAME.equals(user.getUsername())) {
            throw new IllegalArgumentException(BOT_MANAGED_MESSAGE);
        }
        return user;
    }

    // 마이페이지의 계정 탈퇴. 회원(고객) 계정만 스스로 지울 수 있다 — 직원·관리자 계정은 회사가 관리하므로 관리자가 지운다.
    // 비밀번호로 본인을 확인한다 (로그인된 브라우저를 남이 만졌을 때 한 번에 지워지지 않게)
    @Transactional
    public void withdraw(Long userId, boolean isEmployeeOrAdmin, String rawPassword) {
        if (isEmployeeOrAdmin) {
            throw new IllegalArgumentException("직원·관리자 계정은 스스로 탈퇴할 수 없습니다. 관리자에게 요청해주세요.");
        }
        User user = findUser(userId);
        if (!loginThrottle.recheckPassword(userId, () -> rawPassword != null && passwordEncoder.matches(rawPassword, user.getPasswordHash()))) {
            throw new IllegalArgumentException("비밀번호가 일치하지 않습니다.");
        }
        if (hasRecords(userId)) {
            throw new IllegalArgumentException("작성한 게시글이나 답변이 있어 바로 탈퇴할 수 없습니다. 관리자에게 문의해주세요.");
        }
        removeUser(user, com.company.cms.domain.billing.Payment.Reason.CANCEL);
    }

    // 계정을 지운다. 구독 중이면 남은 기간을 환불하고 끝낸다 (결제 기록은 구매자 이름·이메일과 함께 남는다). 그 계정이 남긴 문의는 남기되 사람 연결만 끊고, 나머지 참여 기록(근태·휴가·알림·채팅 참여)은 DB 의 ON DELETE 규칙을 따른다
    private void removeUser(User user, com.company.cms.domain.billing.Payment.Reason refundReason) {
        Long userId = user.getId();
        billingService.endSubscription(userId, refundReason);
        inquiryRepository.detachAssignedUser(userId);
        inquiryRepository.detachSubmittedByUser(userId);
        // 채용 지원서: 이름·연락처·이력서를 지우고 기록만 남긴다 (탈퇴 뒤에도 개인정보가 남거나 결과 메일이 가지 않게)
        careerApplicationService.anonymizeForUser(userId);
        userRoleRepository.deleteAllByUserId(userId);
        userRepository.delete(user);
        userSecurityStateService.evict(userId);
        closeStreamsAfterCommit(userId);
    }

    @Transactional
    public void unlockUser(Long userId, boolean isAdmin) {
        assertAdmin(isAdmin);
        findManagedUser(userId).unlock();
        userSecurityStateService.evict(userId);
    }

    // 인트라넷 실시간 연결을 bye(revoked)로 닫는다. 변경이 실제로 저장된 뒤에만 닫는다 (docs/sse-migration.md 7절)
    private void closeStreamsAfterCommit(Long userId) {
        streamRegistry.closeUserAfterCommit(userId, IntranetStreamRegistry.CloseReason.REVOKED);
    }

    private User findUser(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
    }

    private Role findRole(String roleName) {
        return roleRepository.findByRoleName(roleName)
                .orElseThrow(() -> new EntityNotFoundException("존재하지 않는 권한입니다: " + roleName));
    }

    private void assertAdmin(boolean isAdmin) {
        if (!isAdmin) {
            throw new AccessDeniedException("관리자 전용 기능입니다.");
        }
    }
}
