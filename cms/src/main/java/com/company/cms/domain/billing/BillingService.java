package com.company.cms.domain.billing;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.domain.user.entity.BillingCycle;
import com.company.cms.domain.user.entity.RoleTier;
import com.company.cms.domain.user.entity.SubscriptionPlan;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

// 모의 결제 (데모: 실제 돈은 오가지 않는다). 테스트 카드로 구독을 결제하고, 플랜을 바꾸거나 해지하면 남은 기간을
// 일할 계산해 환불하며, 이용 기간이 끝나면 같은 카드로 자동 갱신한다. 금액은 늘 서버(PlanPricing)가 정한다
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class BillingService {

    public static final int PAGE_SIZE = 10;
    // 서버가 오래 꺼져 있었어도 한 번에 너무 많이 몰아 결제하지 않게 한 사람당 갱신 횟수 상한
    private static final int MAX_RENEWALS_PER_RUN = 24;

    private static final Logger log = LoggerFactory.getLogger(BillingService.class);
    private static final Pattern EXPIRY = Pattern.compile("^(0[1-9]|1[0-2])\\s*/\\s*(\\d{2})$");
    private static final DateTimeFormatter ORDER_TIME = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final PaymentRepository paymentRepository;
    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    // method 를 안 보내면 카드. 카드 칸(번호·유효기간·CVC·소유자)은 카드 결제일 때만 본다
    public record CheckoutRequest(
            @NotNull(message = "플랜을 선택해주세요.") SubscriptionPlan plan,
            @NotNull(message = "결제 주기를 선택해주세요.") BillingCycle billingCycle,
            Payment.Method method,
            @Size(max = 30, message = "카드 번호가 너무 깁니다.") String cardNumber,
            @Size(max = 10, message = "유효기간은 MM/YY 형식입니다.") String expiry,
            @Size(max = 4, message = "CVC 는 3자리입니다.") String cvc,
            @Size(max = 50, message = "카드 소유자 이름은 50자 이내여야 합니다.") String holderName) {

        Payment.Method methodOrDefault() {
            return method == null ? Payment.Method.CARD : method;
        }
    }

    // 결제 화면·해지 확인에 보여 줄 금액. plan 이 FREE 면 해지 견적 (amount 0)
    public record QuoteResponse(SubscriptionPlan plan, BillingCycle billingCycle, int amount, int refund,
                                LocalDateTime periodStart, LocalDateTime periodEnd) {
    }

    public record PaymentResponse(Long id, String orderId, Payment.Kind kind, Payment.Reason reason, SubscriptionPlan plan,
                                  BillingCycle billingCycle, int amount, Payment.Method method, String cardBrand, String cardLast4, String approvalNo,
                                  LocalDateTime periodStart, LocalDateTime periodEnd, Long originalPaymentId, LocalDateTime createdAt,
                                  String buyerName, String buyerEmail,
                                  // 결제를 환불했는지 / (관리자 화면) 지금 이용 중인 기간의 결제라 환불할 수 있는지
                                  boolean refunded, boolean refundable,
                                  // 환불된 결제의 환불 영수증 번호 (영수증 화면에서만 채운다. 목록은 null)
                                  Long refundId) {
        static PaymentResponse of(Payment p, boolean refunded, boolean refundable) {
            return of(p, refunded, refundable, null);
        }

        static PaymentResponse of(Payment p, boolean refunded, boolean refundable, Long refundId) {
            return new PaymentResponse(p.getId(), p.getOrderId(), p.getKind(), p.getReason(), p.getPlan(), p.getBillingCycle(),
                    p.getAmount(), p.getMethod(), p.getCardBrand(), p.getCardLast4(), p.getApprovalNo(), p.getPeriodStart(), p.getPeriodEnd(),
                    p.getOriginalPaymentId(), p.getCreatedAt(), p.getBuyerName(), p.getBuyerEmail(), refunded, refundable, refundId);
        }
    }

    // 결제 결과: 새 결제와 (바꾼 경우) 이전 결제의 남은 기간 환불
    public record CheckoutResponse(PaymentResponse payment, PaymentResponse refund) {
    }

    public record AdminSummary(String month, long paidAmount, long paidCount, long refundAmount, long refundCount) {
    }

    // ── 고객 ──────────────────────────────────────────────

    public QuoteResponse quote(Long userId, SubscriptionPlan plan, BillingCycle cycle) {
        User user = findUser(userId);
        LocalDateTime now = now();
        int refund = currentPayment(user).map(p -> refundAmount(p, now)).orElse(0);
        if (!plan.isPaid()) {
            return new QuoteResponse(plan, BillingCycle.MONTHLY, 0, refund, null, null);
        }
        return new QuoteResponse(plan, cycle, PlanPricing.chargeAmount(plan, cycle), refund, now, now.plusMonths(PlanPricing.periodMonths(cycle)));
    }

    // 테스트 카드나 간편결제(카카오페이·토스페이, 모의 승인)로 결제한다. 구독 중이면 지금 결제의 남은 기간을 먼저 환불하고 새 플랜을 오늘부터 다시 결제한다
    @Transactional
    public CheckoutResponse checkout(Long userId, CheckoutRequest request) {
        // 같은 사람이 결제 버튼을 두 번 눌러도 차례로 처리해 두 번 결제되지 않게 한다
        User user = userRepository.findAndLockById(userId).orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        SubscriptionPlan plan = request.plan();
        BillingCycle cycle = request.billingCycle();
        if (!plan.isPaid()) {
            throw new IllegalArgumentException("유료 플랜(LITE/PRO/SUPER)만 결제할 수 있습니다. 해지는 구독 해지로 해주세요.");
        }
        if (user.isSubscribed() && user.getPlan() == plan && user.getBillingCycle() == cycle) {
            throw new IllegalArgumentException("이미 이용 중인 플랜과 결제 주기입니다.");
        }
        Payment.Method method = request.methodOrDefault();
        // 카드만 번호·유효기간·CVC 를 확인한다. 간편결제는 화면의 모의 승인 창에서 승인한 것으로 본다
        String cardBrand = null;
        String cardLast4 = null;
        if (method == Payment.Method.CARD) {
            cardBrand = verifyCard(request).brand();
            String digits = digitsOf(request.cardNumber());
            cardLast4 = digits.substring(digits.length() - 4);
        }

        LocalDateTime now = now();
        boolean change = user.isSubscribed();
        Payment refund = change ? refundCurrent(user, Payment.Reason.CHANGE, now) : null;
        LocalDateTime end = now.plusMonths(PlanPricing.periodMonths(cycle));
        Payment payment = paymentRepository.save(Payment.charge(orderId(now), user.getId(), user.getFullName(), user.getEmail(),
                change ? Payment.Reason.CHANGE : Payment.Reason.NEW, plan, cycle, PlanPricing.chargeAmount(plan, cycle),
                method, cardBrand, cardLast4, approvalNo(), now, end, now));
        user.subscribe(plan, cycle, now, end);
        return new CheckoutResponse(PaymentResponse.of(payment, false, false), refund == null ? null : PaymentResponse.of(refund, false, false));
    }

    // 구독 해지: 지금 결제의 남은 기간을 환불하고 Free 로 바꾼다. 환불이 없으면(남은 기간 0 등) null
    @Transactional
    public PaymentResponse cancel(Long userId) {
        User user = userRepository.findAndLockById(userId).orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        if (!user.isSubscribed()) {
            throw new IllegalArgumentException("구독 중인 플랜이 없습니다.");
        }
        Payment refund = refundCurrent(user, Payment.Reason.CANCEL, now());
        user.unsubscribe();
        return refund == null ? null : PaymentResponse.of(refund, false, false);
    }

    // 구독을 끝낸다: 계정을 지우거나(탈퇴·관리자 삭제) 직원 이상으로 등급을 바꿀 때. 남은 기간이 있으면 환불하고 Free 로 바꾼다.
    // 구독 중이 아니면 아무것도 하지 않는다. 환불이 없으면 null
    @Transactional
    public PaymentResponse endSubscription(Long userId, Payment.Reason reason) {
        User user = userRepository.findAndLockById(userId).orElse(null);
        if (user == null || !user.isSubscribed()) return null;
        Payment refund = refundCurrent(user, reason, now());
        user.unsubscribe();
        return refund == null ? null : PaymentResponse.of(refund, false, false);
    }

    public PageResponse<PaymentResponse> myPayments(Long userId, int page) {
        return toPage(paymentRepository.findAllByUserIdOrderByIdDesc(userId, PageRequest.of(Math.max(page, 0), PAGE_SIZE)), p -> false);
    }

    // 영수증: 내 결제만 (남의 번호를 넣으면 없는 것과 같게 404)
    public PaymentResponse myPayment(Long userId, Long paymentId) {
        Payment p = paymentRepository.findByIdAndUserId(paymentId, userId)
                .orElseThrow(() -> new EntityNotFoundException("결제 내역을 찾을 수 없습니다."));
        Long refundId = refundIdOf(p);
        return PaymentResponse.of(p, refundId != null, false, refundId);
    }

    // ── 관리자 ────────────────────────────────────────────

    public PageResponse<PaymentResponse> adminPayments(Payment.Kind kind, String q, int page) {
        // 검색어의 %·_ 는 글자 그대로 찾는다 ("_" 만 넣어도 모든 결제가 걸리지 않게)
        String query = q == null || q.isBlank() ? null : com.company.cms.common.search.FulltextQuery.escapeLike(q.strip());
        Page<Payment> result = paymentRepository.search(kind, query, PageRequest.of(Math.max(page, 0), PAGE_SIZE));
        Set<Long> userIds = result.getContent().stream().map(Payment::getUserId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, User> users = userRepository.findAllById(userIds).stream().collect(Collectors.toMap(User::getId, Function.identity()));
        return toPage(result, p -> isCurrent(p, users.get(p.getUserId())));
    }

    public PaymentResponse adminPayment(Long paymentId) {
        Payment p = findPayment(paymentId);
        User user = p.getUserId() == null ? null : userRepository.findById(p.getUserId()).orElse(null);
        Long refundId = refundIdOf(p);
        return PaymentResponse.of(p, refundId != null, refundId == null && isCurrent(p, user), refundId);
    }

    // 관리자 환불 확인창에 보여 줄 금액: 지금 환불하면 돌려줄 남은 기간 금액 (아무것도 바꾸지 않는다)
    public int adminRefundQuote(Long paymentId) {
        Payment p = findPayment(paymentId);
        User user = p.getUserId() == null ? null : userRepository.findById(p.getUserId()).orElse(null);
        if (p.getKind() != Payment.Kind.PAYMENT || user == null || !isCurrent(p, user) || isRefunded(p)) {
            throw new IllegalArgumentException("지금 이용 중인 기간의 결제만 환불할 수 있습니다.");
        }
        LocalDateTime now = now();
        return currentPayment(user).map(current -> refundAmount(current, now)).orElse(0);
    }

    // 이번 달(한국 시간) 결제·환불 합계
    public AdminSummary adminSummary() {
        YearMonth month = YearMonth.now(clock);
        LocalDateTime from = month.atDay(1).atStartOfDay();
        LocalDateTime to = month.plusMonths(1).atDay(1).atStartOfDay();
        return new AdminSummary(month.toString(),
                paymentRepository.sumBetween(Payment.Kind.PAYMENT, from, to), paymentRepository.countBetween(Payment.Kind.PAYMENT, from, to),
                paymentRepository.sumBetween(Payment.Kind.REFUND, from, to), paymentRepository.countBetween(Payment.Kind.REFUND, from, to));
    }

    // 관리자 환불: 지금 이용 중인 기간의 결제만. 남은 기간을 환불하고 그 계정을 Free 로 바꾼다
    @Transactional
    public PaymentResponse adminRefund(Long paymentId) {
        Payment p = findPayment(paymentId);
        User user = p.getUserId() == null ? null
                : userRepository.findAndLockById(p.getUserId()).orElse(null);
        if (p.getKind() != Payment.Kind.PAYMENT || user == null || !isCurrent(p, user) || isRefunded(p)) {
            throw new IllegalArgumentException("지금 이용 중인 기간의 결제만 환불할 수 있습니다.");
        }
        Payment refund = refundCurrent(user, Payment.Reason.ADMIN, now());
        user.unsubscribe();
        return refund == null ? null : PaymentResponse.of(refund, false, false);
    }

    // ── 자동 갱신 ─────────────────────────────────────────

    // 매일 새벽 (BatchJobs): 이용 기간이 끝난 구독을 마지막 결제 수단으로 다시 결제한다. 한 사람씩 따로 커밋해 한 명의 실패가 다른 사람을 막지 않는다
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    public int renewDue() {
        LocalDateTime now = now();
        int renewed = 0;
        for (Long userId : userRepository.findSubscriptionsEndingBy(now)) {
            try {
                Integer count = transactionTemplate.execute(status -> renewOne(userId, now));
                renewed += count == null ? 0 : count;
            } catch (RuntimeException e) {
                log.warn("구독 자동 갱신 실패 user={}", userId, e);
            }
        }
        if (renewed > 0) log.info("구독 자동 갱신 결제 {}건", renewed);
        return renewed;
    }

    private int renewOne(Long userId, LocalDateTime now) {
        User user = userRepository.findAndLockById(userId).orElse(null);
        if (user == null || !user.isSubscribed() || user.getSubscriptionEndsAt() == null) return 0;
        Payment last = paymentRepository.findFirstByUserIdAndKindOrderByIdDesc(userId, Payment.Kind.PAYMENT).orElse(null);
        // 갱신하지 않고 Free 로 돌리는 경우: 직원 이상은 구독 없이 모든 기능을 쓰고(해지 버튼도 없다),
        // 결제 기록이 없는 구독(결제 기능 이전부터 이용)은 다시 결제할 수단이 없다
        boolean staff = userRoleRepository.findRoleNamesByUserId(userId).stream().anyMatch(RoleTier.STAFF_ROLES::contains);
        if (staff || last == null) {
            log.info("구독 자동 갱신 대신 해지 user={} ({})", userId, staff ? "직원 계정" : "결제 수단 없음");
            user.unsubscribe();
            return 0;
        }
        int count = 0;
        LocalDateTime start = user.getSubscriptionEndsAt();
        while (!start.isAfter(now) && count < MAX_RENEWALS_PER_RUN) {
            LocalDateTime end = nextPeriodEnd(user.getSubscribedAt(), start, PlanPricing.periodMonths(user.getBillingCycle()));
            paymentRepository.save(Payment.charge(orderId(now), userId, user.getFullName(), user.getEmail(), Payment.Reason.RENEWAL,
                    user.getPlan(), user.getBillingCycle(), PlanPricing.chargeAmount(user.getPlan(), user.getBillingCycle()),
                    last.getMethod(), last.getCardBrand(), last.getCardLast4(), approvalNo(), start, end, now));
            user.extendSubscription(end);
            start = end;
            count++;
        }
        return count;
    }

    // ── 내부 ──────────────────────────────────────────────

    // 갱신한 이용 기간이 끝나는 시각: 처음 결제한 날(anchor)에서 주기의 배수만큼 지난 시각 중 start 다음 것.
    // start 에서 한 달을 더해 가면 31일에 결제한 구독이 2/28 → 3/28 … 로 밀린 채 굳었다 (이제 2/28 → 3/31 → 4/30)
    static LocalDateTime nextPeriodEnd(LocalDateTime anchor, LocalDateTime start, int periodMonths) {
        if (anchor == null || anchor.isAfter(start)) return start.plusMonths(periodMonths);
        long periods = ChronoUnit.MONTHS.between(anchor, start) / periodMonths;
        LocalDateTime end = anchor.plusMonths(periods * periodMonths);
        while (!end.isAfter(start)) {
            periods++;
            end = anchor.plusMonths(periods * periodMonths);
        }
        return end;
    }

    // 서버 시각은 초 단위로 맞춘다 (DB 에서 다시 읽은 값과 그대로 비교할 수 있게)
    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }

    // 지금 이용 기간을 덮는 결제: 마지막 결제가 지금 플랜·주기이고 끝나는 시각이 같을 때만 (결제 기능 이전부터 구독 중이면 없다)
    private java.util.Optional<Payment> currentPayment(User user) {
        if (!user.isSubscribed()) return java.util.Optional.empty();
        return paymentRepository.findFirstByUserIdAndKindOrderByIdDesc(user.getId(), Payment.Kind.PAYMENT)
                .filter(p -> isCurrent(p, user))
                .filter(p -> !paymentRepository.existsByOriginalPaymentId(p.getId()));
    }

    private static boolean isCurrent(Payment p, User user) {
        return user != null && p.getKind() == Payment.Kind.PAYMENT && user.isSubscribed()
                && user.getPlan() == p.getPlan() && user.getBillingCycle() == p.getBillingCycle()
                && p.getPeriodEnd() != null && p.getPeriodEnd().equals(user.getSubscriptionEndsAt());
    }

    private Payment refundCurrent(User user, Payment.Reason reason, LocalDateTime now) {
        Payment current = currentPayment(user).orElse(null);
        if (current == null) return null;
        int amount = refundAmount(current, now);
        if (amount <= 0) return null;
        return paymentRepository.save(Payment.refund(orderId(now), current, reason, amount, approvalNo(), now));
    }

    // 남은 기간만큼 일할 계산 (초 단위 비율, 10원 미만 버림). 기간이 시작되기 전이면 전액
    static int refundAmount(Payment p, LocalDateTime now) {
        if (p.getPeriodStart() == null || p.getPeriodEnd() == null || p.getAmount() <= 0) return 0;
        long total = Duration.between(p.getPeriodStart(), p.getPeriodEnd()).toSeconds();
        if (total <= 0) return 0;
        LocalDateTime from = now.isBefore(p.getPeriodStart()) ? p.getPeriodStart() : now;
        long remaining = Math.max(0, Duration.between(from, p.getPeriodEnd()).toSeconds());
        long raw = (long) p.getAmount() * remaining / total;
        return (int) (raw / 10 * 10);
    }

    // 테스트 카드만 받는다. 형식이 틀리면 400, 거절 카드면 카드사 거절 메시지로 400
    private TestCards.Card verifyCard(CheckoutRequest request) {
        if (isBlank(request.cardNumber())) throw new IllegalArgumentException("카드 번호를 입력해주세요.");
        if (isBlank(request.expiry())) throw new IllegalArgumentException("유효기간을 입력해주세요.");
        if (isBlank(request.cvc())) throw new IllegalArgumentException("CVC 를 입력해주세요.");
        if (isBlank(request.holderName())) throw new IllegalArgumentException("카드 소유자 이름을 입력해주세요.");
        String digits = digitsOf(request.cardNumber());
        if (!request.cardNumber().matches("[\\d\\s-]+") || digits.length() != 16) {
            throw new IllegalArgumentException("카드 번호 16자리를 입력해주세요.");
        }
        TestCards.Card card = TestCards.find(digits);
        if (card == null) {
            throw new IllegalArgumentException("데모 결제라 테스트 카드 번호만 사용할 수 있습니다. 실제 카드 번호는 입력하지 마세요.");
        }
        Matcher m = EXPIRY.matcher(request.expiry().strip());
        if (!m.matches()) {
            throw new IllegalArgumentException("유효기간은 MM/YY 형식으로 입력해주세요.");
        }
        YearMonth expiry = YearMonth.of(2000 + Integer.parseInt(m.group(2)), Integer.parseInt(m.group(1)));
        if (expiry.isBefore(YearMonth.now(clock))) {
            throw new IllegalArgumentException("유효기간이 지난 카드입니다.");
        }
        if (!request.cvc().strip().matches("\\d{3}")) {
            throw new IllegalArgumentException("CVC 3자리를 입력해주세요.");
        }
        if (card.declineReason() != null) {
            throw new IllegalArgumentException(card.declineReason());
        }
        return card;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static String digitsOf(String cardNumber) {
        return cardNumber.replaceAll("\\D", "");
    }

    // STAR20261006153012-7KQ2ZD
    private static String orderId(LocalDateTime now) {
        String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        StringBuilder sb = new StringBuilder("STAR").append(now.format(ORDER_TIME)).append('-');
        for (int i = 0; i < 6; i++) sb.append(alphabet.charAt(RANDOM.nextInt(alphabet.length())));
        return sb.toString();
    }

    // 카드사 승인번호 흉내: 8자리 숫자
    private static String approvalNo() {
        return String.format("%08d", RANDOM.nextInt(100_000_000));
    }

    private boolean isRefunded(Payment p) {
        return p.getKind() == Payment.Kind.PAYMENT && paymentRepository.existsByOriginalPaymentId(p.getId());
    }

    private Long refundIdOf(Payment p) {
        if (p.getKind() != Payment.Kind.PAYMENT) return null;
        return paymentRepository.findByOriginalPaymentId(p.getId()).map(Payment::getId).orElse(null);
    }

    private PageResponse<PaymentResponse> toPage(Page<Payment> page, java.util.function.Predicate<Payment> current) {
        List<Long> ids = page.getContent().stream().filter(p -> p.getKind() == Payment.Kind.PAYMENT).map(Payment::getId).toList();
        Collection<Long> refunded = ids.isEmpty() ? Set.of() : new HashSet<>(paymentRepository.findRefundedIds(ids));
        return PageResponse.from(page, p -> {
            boolean isRefunded = refunded.contains(p.getId());
            return PaymentResponse.of(p, isRefunded, !isRefunded && current.test(p));
        });
    }

    private Payment findPayment(Long id) {
        return paymentRepository.findById(id).orElseThrow(() -> new EntityNotFoundException("결제 내역을 찾을 수 없습니다."));
    }

    private User findUser(Long id) {
        return userRepository.findById(id).orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
    }
}
