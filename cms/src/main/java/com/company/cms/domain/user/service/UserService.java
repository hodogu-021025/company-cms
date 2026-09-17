package com.company.cms.domain.user.service;

import com.company.cms.common.util.PhoneNumberFormatter;
import com.company.cms.domain.inquiry.repository.InquiryAnswerRepository;
import com.company.cms.domain.inquiry.repository.InquiryRepository;
import com.company.cms.domain.post.repository.PostRepository;
import com.company.cms.domain.stream.service.IntranetStreamRegistry;
import com.company.cms.domain.user.dto.UserProfile;
import com.company.cms.domain.user.dto.UserSummary;
import com.company.cms.domain.user.entity.Role;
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
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserService {

    // 인트라넷(/api/intranet/**)에 들어갈 수 있는 권한
    private static final List<String> INTRANET_ROLES = List.of("ROLE_EMPLOYEE", "ROLE_ADMIN");

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final UserRoleRepository userRoleRepository;
    private final PasswordEncoder passwordEncoder;
    private final UserSecurityStateService userSecurityStateService;
    private final PostRepository postRepository;
    private final InquiryRepository inquiryRepository;
    private final InquiryAnswerRepository inquiryAnswerRepository;
    private final IntranetStreamRegistry streamRegistry;
    private final EmailVerificationService emailVerificationService;

    // 관리자가 아니어도(비회원 신분에서) 스스로 가입하는 경로. 항상 MEMBER 권한만 부여한다 -
    // 사원/관리자 권한은 지금처럼 관리자가 createUser로 직접 만들어야 한다.
    @Transactional
    public Long signup(String username, String rawPassword, String fullName, String phoneNumber, String email, String emailVerificationToken) {
        if (rawPassword == null || rawPassword.length() < 8) {
            throw new IllegalArgumentException("비밀번호는 8자 이상이어야 합니다.");
        }
        if (userRepository.existsByUsername(username)) {
            throw new IllegalArgumentException("이미 사용 중인 아이디입니다: " + username);
        }
        if (userRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("이미 사용 중인 이메일입니다: " + email);
        }
        // 인증코드를 맞힌 이메일만 가입할 수 있다. 토큰은 여기서 한 번 쓰고 지워진다
        emailVerificationService.consume(email, emailVerificationToken);

        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(rawPassword))
                .fullName(fullName)
                .phoneNumber(PhoneNumberFormatter.normalize(phoneNumber))
                .email(email)
                .build();
        userRepository.save(user);

        userRoleRepository.save(new UserRole(user, findRole("ROLE_MEMBER")));

        return user.getId();
    }

    @Transactional
    public void subscribe(Long userId, SubscriptionPlan plan, BillingCycle billingCycle) {
        findUser(userId).subscribe(plan, billingCycle);
    }

    @Transactional
    public void unsubscribe(Long userId) {
        findUser(userId).unsubscribe();
    }

    public boolean isSubscribed(Long userId) {
        return findUser(userId).isSubscribed();
    }

    public UserProfile getProfile(Long userId) {
        User user = findUser(userId);
        return new UserProfile(
                user.getFullName(), user.getEmail(), user.getPhoneNumber(), user.getPlan(), user.getBillingCycle());
    }

    // 본인 정보 수정. 이메일은 unique 컬럼이라, 다른 사람이 쓰는 주소로 바꾸려 하면 DB 제약 오류(500) 대신
    // 가입 때와 같은 문구의 400 으로 돌려준다. 자기 이메일 그대로 저장하는 경우는 중복으로 보지 않는다.
    @Transactional
    public void updateProfile(Long userId, String fullName, String email, String phoneNumber) {
        User user = findUser(userId);
        String normalizedEmail = email.trim();
        if (!normalizedEmail.equalsIgnoreCase(user.getEmail()) && userRepository.existsByEmail(normalizedEmail)) {
            throw new IllegalArgumentException("이미 사용 중인 이메일입니다: " + normalizedEmail);
        }
        // 전화번호는 입력 방식과 상관없이 "010-1234-5678" 형태로 저장한다 (PhoneNumberFormatter 참고)
        user.updateProfile(fullName.trim(), normalizedEmail, PhoneNumberFormatter.normalize(phoneNumber));
    }

    @Transactional
    public Long createUser(String username, String rawPassword, String fullName, String email,
                            String department, List<String> roleNames, boolean isAdmin) {
        assertAdmin(isAdmin);

        if (rawPassword == null || rawPassword.length() < 8) {
            throw new IllegalArgumentException("비밀번호는 8자 이상이어야 합니다.");
        }
        if (userRepository.existsByUsername(username)) {
            throw new IllegalArgumentException("이미 사용 중인 아이디입니다: " + username);
        }
        if (userRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("이미 사용 중인 이메일입니다: " + email);
        }
        if (roleNames == null || roleNames.isEmpty()) {
            throw new IllegalArgumentException("최소 하나 이상의 권한을 지정해야 합니다.");
        }

        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(rawPassword))
                .fullName(fullName)
                .email(email)
                .department(department)
                .build();
        userRepository.save(user);

        for (String roleName : roleNames) {
            Role role = findRole(roleName);
            userRoleRepository.save(new UserRole(user, role));
        }

        return user.getId();
    }

    public List<UserSummary> listUsers(boolean isAdmin) {
        assertAdmin(isAdmin);
        // 알림 봇(starbot)은 사람이 아니라 목록에서 뺀다
        return userRepository.findAllWithRoles().stream()
                .filter(user -> !com.company.cms.domain.messenger.service.MessengerService.BOT_USERNAME.equals(user.getUsername()))
                .map(UserSummary::from).toList();
    }

    @Transactional
    public void assignRole(Long userId, String roleName, boolean isAdmin) {
        assertAdmin(isAdmin);

        User user = findUser(userId);
        Role role = findRole(roleName);

        if (userRoleRepository.existsById(new UserRoleId(userId, role.getId()))) {
            throw new IllegalArgumentException("이미 부여된 권한입니다: " + roleName);
        }

        userRoleRepository.save(new UserRole(user, role));
    }

    @Transactional
    public void revokeRole(Long userId, String roleName, boolean isAdmin) {
        assertAdmin(isAdmin);

        Role role = findRole(roleName);
        UserRoleId userRoleId = new UserRoleId(userId, role.getId());

        if (!userRoleRepository.existsById(userRoleId)) {
            throw new IllegalArgumentException("부여되지 않은 권한입니다: " + roleName);
        }

        userRoleRepository.deleteById(userRoleId);

        // 직원·관리자 권한이 하나도 남지 않으면 인트라넷 실시간 연결도 닫는다
        if (INTRANET_ROLES.contains(roleName) && !userRoleRepository.existsByUser_IdAndRole_RoleNameIn(userId, INTRANET_ROLES)) {
            closeStreamsAfterCommit(userId);
        }
    }

    // 관리자가 계정을 명시적으로 잠근다. 잠기면 로그인이 막히고, 이미 발급된 토큰도 보안 상태 캐시를 비워 즉시 거부된다.
    // 자기 자신을 잠그면 관리자 전원이 잠기는 사고로 이어질 수 있어 막는다.
    @Transactional
    public void lockUser(Long userId, Long requesterId, boolean isAdmin) {
        assertAdmin(isAdmin);
        if (userId.equals(requesterId)) {
            throw new IllegalArgumentException("자신의 계정은 잠글 수 없습니다.");
        }
        findUser(userId).lock();
        userSecurityStateService.evict(userId);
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
        User user = findUser(userId);
        if (postRepository.existsByAuthorId(userId) || inquiryAnswerRepository.existsByAuthorId(userId)) {
            throw new IllegalArgumentException("작성한 게시글이나 문의 답변이 있는 계정은 삭제할 수 없습니다. 대신 잠금을 사용하세요.");
        }
        removeUser(user);
    }

    // 마이페이지의 계정 탈퇴. 회원(고객) 계정만 스스로 지울 수 있다 — 직원·관리자 계정은 회사가 관리하므로 관리자가 지운다.
    // 비밀번호로 본인을 확인한다 (로그인된 브라우저를 남이 만졌을 때 한 번에 지워지지 않게)
    @Transactional
    public void withdraw(Long userId, boolean isEmployeeOrAdmin, String rawPassword) {
        if (isEmployeeOrAdmin) {
            throw new IllegalArgumentException("직원·관리자 계정은 스스로 탈퇴할 수 없습니다. 관리자에게 요청해주세요.");
        }
        User user = findUser(userId);
        if (rawPassword == null || !passwordEncoder.matches(rawPassword, user.getPasswordHash())) {
            throw new IllegalArgumentException("비밀번호가 일치하지 않습니다.");
        }
        if (postRepository.existsByAuthorId(userId) || inquiryAnswerRepository.existsByAuthorId(userId)) {
            throw new IllegalArgumentException("작성한 게시글이나 답변이 있어 바로 탈퇴할 수 없습니다. 관리자에게 문의해주세요.");
        }
        removeUser(user);
    }

    // 계정을 지운다. 그 계정이 남긴 문의는 남기되 사람 연결만 끊고, 나머지 참여 기록(근태·휴가·알림·채팅 참여)은 DB 의 ON DELETE 규칙을 따른다
    private void removeUser(User user) {
        Long userId = user.getId();
        inquiryRepository.detachAssignedUser(userId);
        inquiryRepository.detachSubmittedByUser(userId);
        userRoleRepository.deleteAllByUserId(userId);
        userRepository.delete(user);
        userSecurityStateService.evict(userId);
        closeStreamsAfterCommit(userId);
    }

    @Transactional
    public void unlockUser(Long userId, boolean isAdmin) {
        assertAdmin(isAdmin);
        findUser(userId).unlock();
        userSecurityStateService.evict(userId);
    }

    // 인트라넷 실시간 연결을 bye(revoked)로 닫는다. 변경이 실제로 저장된 뒤에만 닫아야, 되돌려진 작업 때문에
    // 멀쩡한 사용자의 연결이 끊기지 않는다 (docs/sse-migration.md 7절)
    private void closeStreamsAfterCommit(Long userId) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            streamRegistry.closeUser(userId, IntranetStreamRegistry.CloseReason.REVOKED);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                streamRegistry.closeUser(userId, IntranetStreamRegistry.CloseReason.REVOKED);
            }
        });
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
