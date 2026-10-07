package com.company.cms.domain.billing;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.audit.AdminAuditService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

// 결제 관리 (/api/admin/** 은 관리자만): 모든 결제·환불 목록, 이번 달 합계, 영수증, 이용 중인 기간의 결제 환불
@RestController
@RequestMapping("/api/admin/payments")
@RequiredArgsConstructor
public class AdminPaymentController {

    private final BillingService billingService;
    private final AdminAuditService audit;

    // kind: PAYMENT / REFUND (없으면 전부), q: 주문번호·구매자 이름·이메일 일부
    @GetMapping
    public ResponseEntity<PageResponse<BillingService.PaymentResponse>> list(
            @RequestParam(required = false) Payment.Kind kind, @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page) {
        return ResponseEntity.ok(billingService.adminPayments(kind, q, page));
    }

    @GetMapping("/summary")
    public ResponseEntity<BillingService.AdminSummary> summary() {
        return ResponseEntity.ok(billingService.adminSummary());
    }

    @GetMapping("/{id}")
    public ResponseEntity<BillingService.PaymentResponse> get(@PathVariable Long id) {
        return ResponseEntity.ok(billingService.adminPayment(id));
    }

    // 환불 확인창의 예상 금액 (지금 환불하면 돌려줄 남은 기간 금액)
    @GetMapping("/{id}/refund-quote")
    public ResponseEntity<Map<String, Integer>> refundQuote(@PathVariable Long id) {
        return ResponseEntity.ok(Map.of("amount", billingService.adminRefundQuote(id)));
    }

    // 남은 기간을 환불하고 그 계정의 구독을 해지한다
    @PostMapping("/{id}/refund")
    public ResponseEntity<Map<String, Object>> refund(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser me) {
        BillingService.PaymentResponse original = billingService.adminPayment(id);
        BillingService.PaymentResponse refund = billingService.adminRefund(id);
        audit.record(me, "결제 환불·구독 해지", original.orderId() + " " + original.buyerName(),
                refund == null ? "환불 금액 없음" : String.format("%,d원 환불", refund.amount()));
        Map<String, Object> body = new HashMap<>();
        body.put("refund", refund);
        return ResponseEntity.ok(body);
    }
}
