package com.company.cms;

import com.company.cms.domain.department.repository.DepartmentRepository;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class DepartmentControllerTest {

    private static final String RAW_PASSWORD = "test1234!";
    private static final String NAME = "부서테스트_개발팀";
    private static final String RENAMED = "부서테스트_플랫폼팀";
    private static final String LATIN = "DeptTest_Sales";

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
    private DepartmentRepository departmentRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User member;
    private User employee;
    private User manager;
    private User admin;

    @BeforeEach
    void setUp() {
        Role employeeRole = findOrCreateRole("ROLE_EMPLOYEE", "사원");
        member = createUser("dept_member", findOrCreateRole("ROLE_MEMBER", "회원"));
        employee = createUser("dept_employee", employeeRole);
        manager = createUser("dept_manager", employeeRole, findOrCreateRole("ROLE_MANAGER", "팀장"));
        admin = createUser("dept_admin", findOrCreateRole("ROLE_ADMIN", "관리자"));
    }

    @AfterEach
    void tearDown() {
        deleteUser(member);
        deleteUser(employee);
        deleteUser(manager);
        deleteUser(admin);
        departmentRepository.findByName(NAME).ifPresent(departmentRepository::delete);
        departmentRepository.findByName(RENAMED).ifPresent(departmentRepository::delete);
        departmentRepository.findAll().stream().filter(d -> d.getName().equalsIgnoreCase(LATIN)).forEach(departmentRepository::delete);
    }

    @Test
    void 관리자가_부서를_만들고_배정하면_조직도와_내_부서에_보이고_이름을_바꾸면_따라가며_사람이_있으면_못_지운다() throws Exception {
        String adm = login(admin.getUsername());
        String emp = login(employee.getUsername());
        String mem = login(member.getUsername());

        // 직원만 조직도를 본다. 배정 전에는 미배정에 있다
        mockMvc.perform(get("/api/intranet/departments/organization").header("Authorization", "Bearer " + mem)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/intranet/departments/mine").header("Authorization", "Bearer " + emp)).andExpect(status().isNoContent());
        // 직원용 조직도에는 미배정 목록을 싣지 않는다 (화면이 그리지 않는 사람의 연락처를 보내지 않게). 관리자용에는 있다
        mockMvc.perform(get("/api/intranet/departments/organization").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.unassigned.length()").value(0));
        mockMvc.perform(get("/api/admin/departments/organization").header("Authorization", "Bearer " + emp)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/departments/organization").header("Authorization", "Bearer " + adm))
                .andExpect(jsonPath("$.unassigned[?(@.id == %d)].fullName".formatted(employee.getId())).value(employee.getFullName()));

        // 직원은 부서를 못 만든다. 관리자가 만들고 같은 이름은 거절
        mockMvc.perform(post("/api/admin/departments").header("Authorization", "Bearer " + emp).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + NAME + "\"}")).andExpect(status().isForbidden());
        MvcResult created = mockMvc.perform(post("/api/admin/departments").header("Authorization", "Bearer " + adm).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\" " + NAME + " \"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value(NAME))
                .andReturn();
        long id = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();
        mockMvc.perform(post("/api/admin/departments").header("Authorization", "Bearer " + adm).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + NAME + "\"}")).andExpect(status().isBadRequest());

        // 직원·팀장을 배정하면 조직도에서 팀장이 먼저 오고, 내 부서에도 보인다
        assign(adm, employee.getId(), id);
        assign(adm, manager.getId(), id);
        mockMvc.perform(get("/api/intranet/departments/organization").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.departments[?(@.id == %d)].members[0].id".formatted(id)).value(manager.getId().intValue()))
                .andExpect(jsonPath("$.departments[?(@.id == %d)].members[0].manager".formatted(id)).value(true))
                .andExpect(jsonPath("$.departments[?(@.id == %d)].members[1].id".formatted(id)).value(employee.getId().intValue()));
        mockMvc.perform(get("/api/intranet/departments/mine").header("Authorization", "Bearer " + emp))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value(NAME))
                .andExpect(jsonPath("$.members.length()").value(2));

        // 사람이 있으면 못 지운다
        mockMvc.perform(delete("/api/admin/departments/" + id).header("Authorization", "Bearer " + adm)).andExpect(status().isBadRequest());

        // 이름을 바꾸면 사용자의 부서 문자열도 따라간다
        mockMvc.perform(put("/api/admin/departments/" + id).header("Authorization", "Bearer " + adm).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + RENAMED + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value(RENAMED));
        assertEquals(RENAMED, userRepository.findById(employee.getId()).orElseThrow().getDepartment());
        mockMvc.perform(get("/api/intranet/departments/mine").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.name").value(RENAMED));

        // 미배정으로 돌린 뒤에는 지울 수 있다
        assign(adm, employee.getId(), null);
        assign(adm, manager.getId(), null);
        mockMvc.perform(get("/api/intranet/departments/mine").header("Authorization", "Bearer " + emp)).andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/admin/departments/" + id).header("Authorization", "Bearer " + adm)).andExpect(status().isNoContent());
        mockMvc.perform(get("/api/intranet/departments").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(id)).isEmpty());
    }

    @Test
    void 잠긴_계정은_직원_조직도와_내_부서에서_빠지고_관리_조직도에는_남으며_응답에_로그인_아이디가_없다() throws Exception {
        String adm = login(admin.getUsername());
        String emp = login(employee.getUsername());
        long id = createDepartment(adm, NAME);
        assign(adm, employee.getId(), id);
        assign(adm, manager.getId(), id);

        mockMvc.perform(post("/api/admin/users/" + manager.getId() + "/lock").header("Authorization", "Bearer " + adm))
                .andExpect(status().is2xxSuccessful());

        MvcResult org = mockMvc.perform(get("/api/intranet/departments/organization").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.departments[?(@.id == %d)].members.length()".formatted(id)).value(1))
                .andExpect(jsonPath("$.departments[?(@.id == %d)].members[0].id".formatted(id)).value(employee.getId().intValue()))
                .andReturn();
        assertFalse(org.getResponse().getContentAsString().contains("\"username\""));
        mockMvc.perform(get("/api/intranet/departments/mine").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.members.length()").value(1));

        // 관리 화면은 잠긴 사람도 보여 준다 (옮기거나 지울 수 있게). 부서 인원도 같은 기준이라 삭제가 막힌다
        mockMvc.perform(get("/api/admin/departments/organization").header("Authorization", "Bearer " + adm))
                .andExpect(jsonPath("$.departments[?(@.id == %d)].members.length()".formatted(id)).value(2))
                .andExpect(jsonPath("$.departments[?(@.id == %d)].members[?(@.id == %d)].inactive".formatted(id, manager.getId())).value(true));
        mockMvc.perform(delete("/api/admin/departments/" + id).header("Authorization", "Bearer " + adm)).andExpect(status().isBadRequest());
    }

    @Test
    void 회원_계정에는_부서를_줄_수_없고_직원_역할을_모두_빼면_부서가_비워져_부서를_지울_수_있다() throws Exception {
        String adm = login(admin.getUsername());
        long id = createDepartment(adm, NAME);

        mockMvc.perform(put("/api/admin/departments/users/" + member.getId()).header("Authorization", "Bearer " + adm)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"departmentId\":" + id + "}"))
                .andExpect(status().isBadRequest());

        assign(adm, employee.getId(), id);
        mockMvc.perform(put("/api/admin/users/" + employee.getId() + "/tier").header("Authorization", "Bearer " + adm)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"tier\": \"MEMBER\"}"))
                .andExpect(status().is2xxSuccessful());
        assertNull(userRepository.findById(employee.getId()).orElseThrow().getDepartment());
        mockMvc.perform(delete("/api/admin/departments/" + id).header("Authorization", "Bearer " + adm)).andExpect(status().isNoContent());
    }

    @Test
    void 대소문자만_바꾸는_이름_변경은_자기_자신과_충돌로_보지_않는다() throws Exception {
        String adm = login(admin.getUsername());
        long id = createDepartment(adm, LATIN);
        mockMvc.perform(put("/api/admin/departments/" + id).header("Authorization", "Bearer " + adm).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + LATIN.toLowerCase() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value(LATIN.toLowerCase()));
    }

    @Test
    void 팀장도_부서_관리는_못_한다() throws Exception {
        String mgr = login(manager.getUsername());
        mockMvc.perform(post("/api/admin/departments").header("Authorization", "Bearer " + mgr).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + NAME + "\"}")).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/departments/organization").header("Authorization", "Bearer " + mgr)).andExpect(status().isForbidden());
    }

    private long createDepartment(String adminToken, String name) throws Exception {
        MvcResult created = mockMvc.perform(post("/api/admin/departments").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();
    }

    private void assign(String token, Long userId, Long departmentId) throws Exception {
        mockMvc.perform(put("/api/admin/departments/users/" + userId).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"departmentId\":" + (departmentId == null ? "null" : departmentId) + "}"))
                .andExpect(status().isNoContent());
    }

    private String login(String username) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(username, RAW_PASSWORD))))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private Role findOrCreateRole(String roleName, String description) {
        return roleRepository.findByRoleName(roleName)
                .orElseGet(() -> roleRepository.save(Role.builder().roleName(roleName).description(description).build()));
    }

    private User createUser(String username, Role... roles) {
        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName(username + "_fullname")
                .email(username + "@example.com")
                .build();
        userRepository.save(user);
        for (Role role : roles) {
            userRoleRepository.save(new UserRole(user, role));
        }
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
