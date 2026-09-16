package com.company.cms;

import com.company.cms.domain.user.dto.LoginRequest;
import com.company.cms.domain.user.entity.Role;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.repository.RoleRepository;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 달력 화면이 쓰는 공휴일 목록 API. 계산과 같은 표를 보는지(추석 3일)까지 확인한다.
@SpringBootTest
@AutoConfigureMockMvc
class HolidayControllerTest {

    private static final String RAW_PASSWORD = "test1234!";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private RoleRepository roleRepository;
    @Autowired
    private UserRoleRepository userRoleRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User employee;

    @BeforeEach
    void setUp() {
        Role role = roleRepository.findByRoleName("ROLE_EMPLOYEE")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_EMPLOYEE").description("사원").build()));
        employee = userRepository.save(User.builder()
                .username("holiday_employee")
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName("공휴일직원")
                .email("holiday_employee@example.com")
                .department("테스트부서")
                .build());
        userRoleRepository.save(new UserRole(employee, role));
    }

    @AfterEach
    void tearDown() {
        userRepository.findByUsername(employee.getUsername()).ifPresent(found -> {
            userRoleRepository.deleteAll(userRoleRepository.findAll().stream()
                    .filter(ur -> ur.getUser().getId().equals(found.getId()))
                    .toList());
            userRepository.delete(found);
        });
    }

    @Test
    void 직원은_기간_안의_공휴일을_날짜순으로_받는다() throws Exception {
        mockMvc.perform(get("/api/intranet/holidays")
                        .param("from", "2026-09-01").param("to", "2026-09-30")
                        .header("Authorization", "Bearer " + login()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].date").value("2026-09-24"))
                .andExpect(jsonPath("$[0].name").value("추석 연휴"))
                .andExpect(jsonPath("$[1].name").value("추석"));
    }

    @Test
    void 기간이_거꾸로면_400_이고_로그인하지_않으면_401_이다() throws Exception {
        mockMvc.perform(get("/api/intranet/holidays")
                        .param("from", "2026-09-30").param("to", "2026-09-01")
                        .header("Authorization", "Bearer " + login()))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/intranet/holidays").param("from", "2026-09-01").param("to", "2026-09-30"))
                .andExpect(status().isUnauthorized());
    }

    private String login() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(employee.getUsername(), RAW_PASSWORD))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }
}
