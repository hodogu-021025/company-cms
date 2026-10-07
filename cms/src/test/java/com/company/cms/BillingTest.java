package com.company.cms;

import com.company.cms.domain.billing.BillingService;
import com.company.cms.domain.billing.PaymentRepository;
import com.company.cms.domain.user.dto.LoginRequest;
import com.company.cms.domain.user.entity.Role;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.repository.RoleRepository;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import com.company.cms.domain.user.service.UserSecurityStateService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 모의 결제: 테스트 카드만 받고, 금액은 서버가 정하며, 변경·해지 때 남은 기간을 환불하고, 기간이 끝나면 자동 갱신한다
@SpringBootTest
@AutoConfigureMockMvc
class BillingTest {

    private static final String RAW_PASSWORD = "test1234!";
    private static final String VISA_OK = "4242 4242 4242 4242";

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
    private PaymentRepository paymentRepository;
    @Autowired
    private BillingService billingService;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private UserSecurityStateService userSecurityStateService;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private TransactionTemplate transactionTemplate;

    private final List<User> users = new ArrayList<>();
    private User member;
    private String token;

    @BeforeEach
    void setUp() throws Exception {
        member = createUser("billing_test_member", role("ROLE_MEMBER", "회원"));
        token = login(member.getUsername());
    }

    @AfterEach
    void tearDown() {
        for (User user : users) {
            sql("DELETE FROM admin_audit_logs WHERE actor_id = ?", user.getId());
            // 환불이 결제를 가리키므로 환불부터 지운다
            sql("DELETE FROM payments WHERE user_id = ? AND kind = 'REFUND'", user.getId());
            sql("DELETE FROM payments WHERE user_id = ?", user.getId());
            // 탈퇴로 계정이 지워진 결제 기록(user_id 가 비었다)은 이메일로 지운다
            sql("DELETE FROM payments WHERE user_id IS NULL AND buyer_email = ? AND kind = 'REFUND'", user.getEmail());
            sql("DELETE FROM payments WHERE user_id IS NULL AND buyer_email = ?", user.getEmail());
            userRoleRepository.deleteAll(userRoleRepository.findAll().stream().filter(ur -> ur.getUser().getId().equals(user.getId())).toList());
            userRepository.findById(user.getId()).ifPresent(userRepository::delete);
            userSecurityStateService.evict(user.getId());
        }
    }

    @Test
    void 테스트_카드로_결제하면_서버가_정한_금액으로_결제되고_구독이_시작된다() throws Exception {
        // 연간 PRO: 월 29,900원 15% 할인 → 25,400원 × 12
        JsonNode result = json(checkout("PRO", "YEARLY", VISA_OK).andExpect(status().isOk()));
        JsonNode payment = result.get("payment");
        assertEquals(304_800, payment.get("amount").asInt());
        assertEquals("VISA", payment.get("cardBrand").asText());
        assertEquals("4242", payment.get("cardLast4").asText());
        // 수단을 안 보내면 카드 결제
        assertEquals("CARD", payment.get("method").asText());
        assertEquals("NEW", payment.get("reason").asText());
        assertTrue(payment.get("orderId").asText().startsWith("STAR"));
        assertTrue(result.get("refund").isNull());

        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.plan").value("PRO"))
                .andExpect(jsonPath("$.billingCycle").value("YEARLY"))
                .andExpect(jsonPath("$.subscriptionEndsAt").value(payment.get("periodEnd").asText()));

        // 내 결제 내역과 영수증
        mockMvc.perform(get("/api/users/me/billing/payments").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].orderId").value(payment.get("orderId").asText()));
        mockMvc.perform(get("/api/users/me/billing/payments/" + payment.get("id").asLong()).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.buyerName").value(member.getFullName()));
    }

    @Test
    void 거절_카드는_결제되지_않고_실제_카드_번호나_잘못된_형식은_받지_않는다() throws Exception {
        checkout("LITE", "MONTHLY", "4000000000000002").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("한도 초과")));
        checkout("LITE", "MONTHLY", "4000 0000 0000 9995").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("잔액")));
        checkout("LITE", "MONTHLY", "4111111111111111").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("테스트 카드")));
        checkout("LITE", "MONTHLY", "4242").andExpect(status().isBadRequest());
        checkout("LITE", "MONTHLY", VISA_OK, "01/20", "123").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("유효기간")));
        checkout("LITE", "MONTHLY", VISA_OK, "12/40", "12").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("CVC")));
        checkout("FREE", "MONTHLY", VISA_OK).andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.plan").value("FREE"));
        assertEquals(0, paymentRepository.findAllByUserIdOrderByIdDesc(member.getId(), org.springframework.data.domain.Pageable.unpaged()).getTotalElements());
    }

    @Test
    void 플랜을_바꾸면_남은_기간을_환불하고_새_플랜을_결제하며_같은_플랜은_다시_결제하지_않는다() throws Exception {
        checkout("LITE", "MONTHLY", VISA_OK).andExpect(status().isOk());
        checkout("LITE", "MONTHLY", VISA_OK).andExpect(status().isBadRequest());

        // 견적: 방금 결제했으니 거의 전액 환불
        mockMvc.perform(get("/api/users/me/billing/quote").param("plan", "PRO").param("billingCycle", "MONTHLY")
                        .header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.amount").value(29_900))
                .andExpect(jsonPath("$.refund").value(org.hamcrest.Matchers.greaterThanOrEqualTo(9_800)));

        JsonNode result = json(checkout("PRO", "MONTHLY", "5555555555554444").andExpect(status().isOk()));
        assertEquals("CHANGE", result.get("payment").get("reason").asText());
        assertEquals("MASTER", result.get("payment").get("cardBrand").asText());
        assertEquals("REFUND", result.get("refund").get("kind").asText());
        int refund = result.get("refund").get("amount").asInt();
        assertTrue(refund >= 9_800 && refund <= 9_900, "refund=" + refund);
        assertEquals(0, refund % 10);

        mockMvc.perform(get("/api/users/me/billing/payments").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content[2].refunded").value(true));
    }

    @Test
    void 해지하면_남은_기간을_환불하고_Free로_돌아간다() throws Exception {
        checkout("SUPER", "MONTHLY", VISA_OK).andExpect(status().isOk());
        JsonNode result = json(mockMvc.perform(post("/api/users/me/billing/cancel").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()));
        assertEquals("CANCEL", result.get("refund").get("reason").asText());
        assertTrue(result.get("refund").get("amount").asInt() >= 148_000);

        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.plan").value("FREE"))
                .andExpect(jsonPath("$.subscriptionEndsAt").isEmpty());
        mockMvc.perform(post("/api/users/me/billing/cancel").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
    }

    // 간편결제(카카오페이·토스페이)는 카드 칸 없이 수단만으로 결제되고, 환불·자동 갱신도 같은 수단으로 한다
    @Test
    void 카카오페이와_토스페이는_카드_정보_없이_결제되고_같은_수단으로_환불된다() throws Exception {
        JsonNode kakao = json(easyPay("LITE", "MONTHLY", "KAKAOPAY").andExpect(status().isOk())).get("payment");
        assertEquals("KAKAOPAY", kakao.get("method").asText());
        assertEquals(9_900, kakao.get("amount").asInt());
        assertTrue(kakao.get("cardLast4").isNull());

        JsonNode change = json(easyPay("PRO", "MONTHLY", "TOSSPAY").andExpect(status().isOk()));
        assertEquals("TOSSPAY", change.get("payment").get("method").asText());
        // 바꾸기 전 결제(카카오페이)의 남은 기간은 카카오페이로 돌려준다
        assertEquals("KAKAOPAY", change.get("refund").get("method").asText());

        // 카드는 지금처럼 카드 칸을 모두 받아야 한다
        mockMvc.perform(post("/api/users/me/billing/checkout").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"plan\": \"SUPER\", \"billingCycle\": \"MONTHLY\", \"method\": \"CARD\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("카드 번호를 입력해주세요."));
        // 없는 수단은 받지 않는다
        easyPay("SUPER", "MONTHLY", "PAYCO").andExpect(status().isBadRequest());
    }

    @Test
    void 이용_기간이_끝나면_같은_카드로_자동_갱신된다() throws Exception {
        checkout("LITE", "MONTHLY", "5555555555554444").andExpect(status().isOk());
        // 이용 기간이 방금 끝난 것으로 당긴다
        java.time.LocalDateTime ended = java.time.LocalDateTime.now(com.company.cms.common.config.ClockConfig.ZONE).minusMinutes(1).withNano(0);
        sql("UPDATE users SET subscription_ends_at = ? WHERE user_id = ?", ended, member.getId());

        assertTrue(billingService.renewDue() >= 1);

        JsonNode page = json(mockMvc.perform(get("/api/users/me/billing/payments").header("Authorization", "Bearer " + token)));
        JsonNode renewal = page.get("content").get(0);
        assertEquals("RENEWAL", renewal.get("reason").asText());
        assertEquals(9_900, renewal.get("amount").asInt());
        assertEquals("4444", renewal.get("cardLast4").asText());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.plan").value("LITE"))
                .andExpect(jsonPath("$.subscriptionEndsAt").value(renewal.get("periodEnd").asText()));
    }

    @Test
    void 남의_영수증은_볼_수_없고_직원_계정은_결제할_수_없다() throws Exception {
        long paymentId = json(checkout("LITE", "MONTHLY", VISA_OK)).get("payment").get("id").asLong();

        User other = createUser("billing_test_other", role("ROLE_MEMBER", "회원"));
        String otherToken = login(other.getUsername());
        mockMvc.perform(get("/api/users/me/billing/payments/" + paymentId).header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isNotFound());

        User staff = createUser("billing_test_staff", role("ROLE_EMPLOYEE", "사원"));
        String staffToken = login(staff.getUsername());
        mockMvc.perform(post("/api/users/me/billing/checkout").header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON).content(body("PRO", "MONTHLY", VISA_OK, "12/40", "123")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/users/me/billing/cancel").header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/payments").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    void 관리자는_결제를_찾아보고_이용_중인_기간의_결제를_환불할_수_있다() throws Exception {
        JsonNode payment = json(checkout("PRO", "MONTHLY", VISA_OK)).get("payment");
        User admin = createUser("billing_test_admin", role("ROLE_ADMIN", "관리자"));
        String adminToken = login(admin.getUsername());

        mockMvc.perform(get("/api/admin/payments").param("q", payment.get("orderId").asText()).header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].refundable").value(true));
        mockMvc.perform(get("/api/admin/payments/summary").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paidAmount").value(org.hamcrest.Matchers.greaterThanOrEqualTo(29_900)));

        // 확인창의 예상 환불액: 방금 결제했으니 거의 전액 (아무것도 바뀌지 않는다)
        mockMvc.perform(get("/api/admin/payments/" + payment.get("id").asLong() + "/refund-quote").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.amount").value(org.hamcrest.Matchers.greaterThanOrEqualTo(29_800)));
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.plan").value("PRO"));

        long refundId = json(mockMvc.perform(post("/api/admin/payments/" + payment.get("id").asLong() + "/refund").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.refund.reason").value("ADMIN"))).get("refund").get("id").asLong();
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.plan").value("FREE"));
        mockMvc.perform(post("/api/admin/payments/" + payment.get("id").asLong() + "/refund").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/admin/payments/" + payment.get("id").asLong()).header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.refunded").value(true))
                .andExpect(jsonPath("$.refundable").value(false))
                .andExpect(jsonPath("$.refundId").value(refundId));
        // 고객 영수증에서도 환불 영수증으로 이어진다. 환불한 결제는 다시 견적을 낼 수 없다
        mockMvc.perform(get("/api/users/me/billing/payments/" + payment.get("id").asLong()).header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.refundId").value(refundId));
        mockMvc.perform(get("/api/admin/payments/" + payment.get("id").asLong() + "/refund-quote").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());
    }

    // 결제 기능 이전부터 유료 플랜이던 계정(결제 기록 없음)과 직원 계정은 기간이 끝나도 갱신 결제를 하지 않고 Free 로 돌린다
    @Test
    void 결제_기록이_없는_구독과_직원_계정은_자동_갱신하지_않고_Free로_돌린다() throws Exception {
        User legacy = createUser("billing_test_legacy", role("ROLE_MEMBER", "회원"));
        User staff = createUser("billing_test_staff", role("ROLE_EMPLOYEE", "직원"));
        java.time.LocalDateTime ended = java.time.LocalDateTime.now(com.company.cms.common.config.ClockConfig.ZONE).minusMinutes(1).withNano(0);
        for (User u : List.of(legacy, staff)) {
            sql("UPDATE users SET plan = 'PRO', billing_cycle = 'MONTHLY', subscribed_at = ?, subscription_ends_at = ? WHERE user_id = ?",
                    ended.minusMonths(1), ended, u.getId());
        }

        billingService.renewDue();

        for (User u : List.of(legacy, staff)) {
            User after = userRepository.findById(u.getId()).orElseThrow();
            assertEquals("FREE", after.getPlan().name());
            assertTrue(after.getSubscriptionEndsAt() == null);
            assertEquals(0, paymentRepository.findAllByUserIdOrderByIdDesc(u.getId(), org.springframework.data.domain.PageRequest.of(0, 10)).getTotalElements());
        }
    }

    // 구독 중인 회원을 직원 이상으로 바꾸면 남은 기간을 환불하고 구독을 끝낸다 (직원은 스스로 해지할 수 없어 갱신이 쌓였다)
    @Test
    void 직원으로_바꾸면_남은_기간을_환불하고_구독을_끝낸다() throws Exception {
        checkout("PRO", "MONTHLY", VISA_OK).andExpect(status().isOk());
        User admin = createUser("billing_test_admin", role("ROLE_ADMIN", "관리자"));
        String adminToken = login(admin.getUsername());

        mockMvc.perform(put("/api/admin/users/" + member.getId() + "/tier").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"tier\": \"EMPLOYEE\"}"))
                .andExpect(status().isNoContent());

        User after = userRepository.findById(member.getId()).orElseThrow();
        assertEquals("FREE", after.getPlan().name());
        JsonNode refund = json(mockMvc.perform(get("/api/admin/payments").param("kind", "REFUND").param("q", member.getEmail())
                .header("Authorization", "Bearer " + adminToken))).get("content").get(0);
        assertEquals("ADMIN", refund.get("reason").asText());
        assertTrue(refund.get("amount").asInt() >= 29_000);
    }

    // 구독 중에 탈퇴하면 남은 기간을 환불한다. 계정은 지워져도 결제·환불 기록은 구매자 이름·이메일과 함께 남는다
    @Test
    void 탈퇴하면_남은_기간을_환불하고_결제_기록은_남는다() throws Exception {
        checkout("LITE", "MONTHLY", VISA_OK).andExpect(status().isOk());

        mockMvc.perform(delete("/api/users/me").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"password\": \"" + RAW_PASSWORD + "\"}"))
                .andExpect(status().isNoContent());

        assertTrue(userRepository.findById(member.getId()).isEmpty());
        List<java.util.Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT kind, reason, amount, user_id FROM payments WHERE buyer_email = ? ORDER BY payment_id", member.getEmail());
        assertEquals(2, rows.size());
        assertEquals("REFUND", rows.get(1).get("kind"));
        assertEquals("CANCEL", rows.get(1).get("reason"));
        assertTrue(((Number) rows.get(1).get("amount")).intValue() >= 9_000);
        assertTrue(rows.get(1).get("user_id") == null);
    }

    private ResultActions checkout(String plan, String cycle, String card) throws Exception {
        return checkout(plan, cycle, card, "12/40", "123");
    }

    private ResultActions checkout(String plan, String cycle, String card, String expiry, String cvc) throws Exception {
        return mockMvc.perform(post("/api/users/me/billing/checkout").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(body(plan, cycle, card, expiry, cvc)));
    }

    private ResultActions easyPay(String plan, String cycle, String method) throws Exception {
        return mockMvc.perform(post("/api/users/me/billing/checkout").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"plan\": \"%s\", \"billingCycle\": \"%s\", \"method\": \"%s\"}".formatted(plan, cycle, method)));
    }

    private static String body(String plan, String cycle, String card, String expiry, String cvc) {
        return """
                {"plan": "%s", "billingCycle": "%s", "cardNumber": "%s", "expiry": "%s", "cvc": "%s", "holderName": "HONG GILDONG"}
                """.formatted(plan, cycle, card, expiry, cvc);
    }

    private JsonNode json(ResultActions actions) throws Exception {
        return objectMapper.readTree(actions.andReturn().getResponse().getContentAsString());
    }

    private void sql(String statement, Object... args) {
        transactionTemplate.executeWithoutResult(s -> jdbcTemplate.update(statement, args));
    }

    private String login(String username) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(username, RAW_PASSWORD))))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private Role role(String roleName, String description) {
        return roleRepository.findByRoleName(roleName)
                .orElseGet(() -> roleRepository.save(Role.builder().roleName(roleName).description(description).build()));
    }

    private User createUser(String username, Role role) {
        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName(username + "_name")
                .email(username + "@example.com")
                .build();
        userRepository.save(user);
        userRoleRepository.save(new UserRole(user, role));
        users.add(user);
        return user;
    }
}
