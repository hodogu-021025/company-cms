package com.company.cms.common.config;

import com.company.cms.domain.department.entity.Department;
import com.company.cms.domain.department.repository.DepartmentRepository;
import com.company.cms.domain.messenger.service.MessengerService;
import com.company.cms.domain.user.entity.Role;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.repository.RoleRepository;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);
    // 최초 관리자가 속하는 부서
    private static final String BOOTSTRAP_DEPARTMENT = "경영진";

    private final RoleRepository roleRepository;
    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final PasswordEncoder passwordEncoder;
    private final DepartmentRepository departmentRepository;

    @Value("${admin.bootstrap.username:admin}")
    private String bootstrapUsername;

    // 기본값을 두지 않는다 (환경 변수 ADMIN_BOOTSTRAP_PASSWORD 가 없으면 기동하지 않게)
    @Value("${admin.bootstrap.password}")
    private String bootstrapPassword;

    @Override
    @Transactional
    public void run(String... args) {
        roleRepository.findByRoleName("ROLE_MEMBER")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_MEMBER").description("회원").build()));
        roleRepository.findByRoleName("ROLE_EMPLOYEE")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_EMPLOYEE").description("사원").build()));
        // 팀장: 직원 권한에 더해 같은 부서 직원의 휴가를 1차 승인한다 (계정 관리에서 부여)
        roleRepository.findByRoleName("ROLE_MANAGER")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_MANAGER").description("팀장").build()));
        Role adminRole = roleRepository.findByRoleName("ROLE_ADMIN")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_ADMIN").description("관리자").build()));

        // STAR Bot: 휴가 신청·승인 같은 알림을 사내 채팅 1:1 방으로 보내는 시스템 계정.
        // 역할이 없어 로그인·목록에 나오지 않고, 비밀번호도 무작위라 아무도 쓸 수 없다.
        if (!userRepository.existsByUsername(MessengerService.BOT_USERNAME)) {
            userRepository.save(User.builder()
                    .username(MessengerService.BOT_USERNAME)
                    .passwordHash(passwordEncoder.encode(java.util.UUID.randomUUID().toString()))
                    .fullName(MessengerService.BOT_NAME)
                    .email(MessengerService.BOT_USERNAME + "@local.dev")
                    .build());
            log.info("STAR Bot 계정을 만들었습니다.");
        }

        if (!userRepository.existsByUsername(bootstrapUsername)) {
            // 사용자와 부서는 이름으로 이어지므로, 부서 표에 없으면 내 부서·조직도에서만 "미배정"이 되어
            // 휴가·일정(이름으로 비교)과 어긋난다. 새 DB 에서도 부서 행을 함께 만든다
            departmentRepository.findByName(BOOTSTRAP_DEPARTMENT)
                    .orElseGet(() -> departmentRepository.save(new Department(BOOTSTRAP_DEPARTMENT)));
            User admin = User.builder()
                    .username(bootstrapUsername)
                    .passwordHash(passwordEncoder.encode(bootstrapPassword))
                    .fullName("관리자")
                    .email(bootstrapUsername + "@local.dev")
                    .department(BOOTSTRAP_DEPARTMENT)
                    .build();
            userRepository.save(admin);
            userRoleRepository.save(new UserRole(admin, adminRole));

            // 비밀번호는 로그에 남기지 않는다
            log.warn("최초 관리자 계정을 생성했습니다. username={} — 반드시 로그인 후 비밀번호를 변경하세요.", bootstrapUsername);
        }
    }
}
