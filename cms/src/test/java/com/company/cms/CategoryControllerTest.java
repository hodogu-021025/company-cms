package com.company.cms;

import com.company.cms.domain.post.repository.CategoryRepository;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class CategoryControllerTest {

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
    private CategoryRepository categoryRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User employee;
    private User admin;
    private String slug;

    @BeforeEach
    void setUp() {
        Role employeeRole = roleRepository.findByRoleName("ROLE_EMPLOYEE")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_EMPLOYEE").description("사원").build()));
        Role adminRole = roleRepository.findByRoleName("ROLE_ADMIN")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_ADMIN").description("관리자").build()));

        employee = createUser("category_ctrl_employee", employeeRole);
        admin = createUser("category_ctrl_admin", adminRole);
        slug = "category-ctrl-test-" + System.nanoTime();
    }

    @AfterEach
    void tearDown() {
        categoryRepository.findBySlug(slug).ifPresent(categoryRepository::delete);
        deleteUser(employee);
        deleteUser(admin);
    }

    @Test
    void 관리자가_아니면_카테고리를_생성할_수_없다() throws Exception {
        String employeeToken = login(employee.getUsername());

        mockMvc.perform(post("/api/admin/categories")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name": "공지사항", "slug": "%s", "accessLevel": "PUBLIC", "sortOrder": 1}
                                """.formatted(slug)))
                .andExpect(status().isForbidden());
    }

    @Test
    void 관리자는_카테고리를_생성하고_공개목록에서_조회된다() throws Exception {
        String adminToken = login(admin.getUsername());

        mockMvc.perform(post("/api/admin/categories")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name": "공지사항", "slug": "%s", "accessLevel": "PUBLIC", "sortOrder": 1}
                                """.formatted(slug)))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/categories"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.slug == '%s')]".formatted(slug)).exists());
    }

    @Test
    void EMPLOYEE_카테고리는_비로그인_사용자에게는_숨겨지고_사원에게는_노출된다() throws Exception {
        String adminToken = login(admin.getUsername());
        String employeeToken = login(employee.getUsername());

        mockMvc.perform(post("/api/admin/categories")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name": "사내게시판", "slug": "%s", "accessLevel": "EMPLOYEE", "sortOrder": 1}
                                """.formatted(slug)))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/categories"))
                .andExpect(jsonPath("$[?(@.slug == '%s')]".formatted(slug)).isEmpty());

        mockMvc.perform(get("/api/categories").header("Authorization", "Bearer " + employeeToken))
                .andExpect(jsonPath("$[?(@.slug == '%s')]".formatted(slug)).exists());
    }

    @Test
    void 관리자는_카테고리_정보를_수정할_수_있다() throws Exception {
        String adminToken = login(admin.getUsername());
        Long categoryId = createCategory(adminToken);

        mockMvc.perform(put("/api/admin/categories/" + categoryId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name": "수정된 이름", "slug": "%s", "accessLevel": "EMPLOYEE", "sortOrder": 9}
                                """.formatted(slug)))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/admin/categories").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$[?(@.slug == '%s')].name".formatted(slug)).value("수정된 이름"));
    }

    @Test
    void 자기_자신의_슬러그로_수정하면_중복검사에_걸리지_않는다() throws Exception {
        String adminToken = login(admin.getUsername());
        Long categoryId = createCategory(adminToken);

        mockMvc.perform(put("/api/admin/categories/" + categoryId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name": "이름만 변경", "slug": "%s", "accessLevel": "PUBLIC", "sortOrder": 1}
                                """.formatted(slug)))
                .andExpect(status().isNoContent());
    }

    @Test
    void 중복된_슬러그로_생성하면_400() throws Exception {
        String adminToken = login(admin.getUsername());
        createCategory(adminToken);

        mockMvc.perform(post("/api/admin/categories")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name": "다른이름", "slug": "%s", "accessLevel": "PUBLIC", "sortOrder": 2}
                                """.formatted(slug)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 비활성화하면_공개목록에서_사라지고_관리자_전체목록에는_남는다() throws Exception {
        String adminToken = login(admin.getUsername());
        Long categoryId = createCategory(adminToken);

        mockMvc.perform(post("/api/admin/categories/" + categoryId + "/deactivate")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/categories"))
                .andExpect(jsonPath("$[?(@.slug == '%s')]".formatted(slug)).isEmpty());

        mockMvc.perform(get("/api/admin/categories").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$[?(@.slug == '%s')]".formatted(slug)).exists());
    }

    private Long createCategory(String adminToken) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/admin/categories")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name": "공지사항", "slug": "%s", "accessLevel": "PUBLIC", "sortOrder": 1}
                                """.formatted(slug)))
                .andReturn();
        return ((Number) objectMapper.readTree(result.getResponse().getContentAsString())
                .get("categoryId").numberValue()).longValue();
    }

    private String login(String username) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(username, RAW_PASSWORD))))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private User createUser(String username, Role role) {
        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName(username + "_fullname")
                .email(username + "@example.com")
                .department("테스트부서")
                .build();
        userRepository.save(user);
        userRoleRepository.save(new UserRole(user, role));
        return user;
    }

    private void deleteUser(User user) {
        userRepository.findByUsername(user.getUsername()).ifPresent(found -> {
            userRoleRepository.deleteAll(userRoleRepository.findAll().stream()
                    .filter(ur -> ur.getUser().getId().equals(found.getId()))
                    .toList());
            userRepository.delete(found);
        });
    }
}
