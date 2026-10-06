package com.company.cms.domain.billing;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.user.entity.BillingCycle;
import com.company.cms.domain.user.entity.SubscriptionPlan;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

// 내 구독 결제 (모의 결제). 결제·해지·견적은 고객(회원) 계정만, 결제 내역·영수증은 본인 것만
@RestController
@RequestMapping("/api/users/me/billing")
@RequiredArgsConstructor
public class BillingController {

    private final BillingService billingService;

    // 구독은 고객(회원) 계정의 일이다. 직원·팀장·관리자는 화면에서도 "모든 기능 이용 가능"으로 버튼을 숨긴다
    private static void assertCustomer(AuthenticatedUser user) {
        if (user.isEmployee() || user.isManager()) {
            throw new AccessDeniedException("직원·관리자 계정은 구독을 바꿀 수 없습니다.");
        }
    }

    @GetMapping("/quote")
    public ResponseEntity<BillingService.QuoteResponse> quote(
            @RequestParam SubscriptionPlan plan, @RequestParam(defaultValue = "MONTHLY") BillingCycle billingCycle,
            @AuthenticationPrincipal AuthenticatedUser me) {
        assertCustomer(me);
        return ResponseEntity.ok(billingService.quote(me.userId(), plan, billingCycle));
    }

    @PostMapping("/checkout")
    public ResponseEntity<BillingService.CheckoutResponse> checkout(
            @Valid @RequestBody BillingService.CheckoutRequest request, @AuthenticationPrincipal AuthenticatedUser me) {
        assertCustomer(me);
        return ResponseEntity.ok(billingService.checkout(me.userId(), request));
    }

    // 해지: 남은 기간 환불이 있으면 { refund: {...} }, 없으면 { refund: null }
    @PostMapping("/cancel")
    public ResponseEntity<Map<String, Object>> cancel(@AuthenticationPrincipal AuthenticatedUser me) {
        assertCustomer(me);
        Map<String, Object> body = new HashMap<>();
        body.put("refund", billingService.cancel(me.userId()));
        return ResponseEntity.ok(body);
    }

    @GetMapping("/payments")
    public ResponseEntity<PageResponse<BillingService.PaymentResponse>> payments(
            @RequestParam(defaultValue = "0") int page, @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(billingService.myPayments(me.userId(), page));
    }

    @GetMapping("/payments/{id}")
    public ResponseEntity<BillingService.PaymentResponse> payment(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(billingService.myPayment(me.userId(), id));
    }
}
