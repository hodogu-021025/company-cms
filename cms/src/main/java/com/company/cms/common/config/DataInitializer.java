package com.company.cms.common.config;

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

    private final RoleRepository roleRepository;
    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${admin.bootstrap.username:admin}")
    private String bootstrapUsername;

    @Value("${admin.bootstrap.password:ChangeMe123!}")
    private String bootstrapPassword;

    @Override
    @Transactional
    public void run(String... args) {
        roleRepository.findByRoleName("ROLE_MEMBER")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_MEMBER").description("회원").build()));
        roleRepository.findByRoleName("ROLE_EMPLOYEE")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_EMPLOYEE").description("사원").build()));
        Role adminRole = roleRepository.findByRoleName("ROLE_ADMIN")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_ADMIN").description("관리자").build()));

        if (!userRepository.existsByUsername(bootstrapUsername)) {
            User admin = User.builder()
                    .username(bootstrapUsername)
                    .passwordHash(passwordEncoder.encode(bootstrapPassword))
                    .fullName("관리자")
                    .email(bootstrapUsername + "@local.dev")
                    .department("경영진")
                    .build();
            userRepository.save(admin);
            userRoleRepository.save(new UserRole(admin, adminRole));

            log.warn("최초 관리자 계정을 생성했습니다. username={}, password={} — 반드시 로그인 후 비밀번호를 변경하세요.",
                    bootstrapUsername, bootstrapPassword);
        }
    }
}
