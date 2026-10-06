package com.company.cms.domain.user.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "users")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class User extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "user_id")
    private Long id;

    @Column(name = "username", length = 50, nullable = false, unique = true)
    private String username;

    @Column(name = "password_hash", length = 255, nullable = false)
    private String passwordHash;

    @Column(name = "full_name", length = 50, nullable = false)
    private String fullName;

    @Column(name = "email", length = 100, nullable = false, unique = true)
    private String email;

    @Column(name = "phone_number", length = 20)
    private String phoneNumber;

    @Column(name = "department", length = 50)
    private String department;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private UserStatus status;

    @Column(name = "failed_login_attempts", nullable = false)
    private int failedLoginAttempts;

    // 실제 결제 연동 없이 상태만 갖는 "가짜" 구독 플랜. AI 월정액 상품을 흉내낸 것으로,
    // MEMBER 권한을 가진 회원이 스스로 바꿀 수 있다. FREE가 미구독 상태다.
    @Enumerated(EnumType.STRING)
    @Column(name = "plan", length = 20, nullable = false)
    private SubscriptionPlan plan;

    // 유료 플랜의 결제 주기. FREE(미구독)일 때는 의미가 없으므로 MONTHLY로 되돌려 둔다.
    @Enumerated(EnumType.STRING)
    @Column(name = "billing_cycle", length = 20, nullable = false)
    private BillingCycle billingCycle;

    // 구독을 시작하거나 플랜·결제 주기를 바꾼 시각 (V55). 미구독이면 null
    @Column(name = "subscribed_at")
    private LocalDateTime subscribedAt;

    @Column(name = "last_login_at")
    private LocalDateTime lastLoginAt;

    // 인트라넷 채팅을 마지막으로 폴링한 시각(온라인 표시용). UserRepository.touchLastSeen 이 갱신한다.
    @Column(name = "last_seen_at")
    private LocalDateTime lastSeenAt;

    // 마지막 접속 시각: 채팅 폴링 기록이 없으면 마지막 로그인 시각으로 대신한다
    public LocalDateTime lastSeenOrLogin() {
        return lastSeenAt != null ? lastSeenAt : lastLoginAt;
    }

    // 이 시각 이전에 발급된 리프레시 토큰은 AuthService.refresh()에서 거부된다.
    // JWT는 무상태라 개별 토큰을 서버가 직접 폐기할 수 없으므로, 비밀번호 변경 시각을 기준으로
    // 그보다 오래된 토큰을 일괄 무효화하는 방식으로 "비밀번호 변경 시 기존 세션 종료"를 구현한다.
    @Column(name = "password_changed_at", nullable = false)
    private LocalDateTime passwordChangedAt;

    @OneToMany(mappedBy = "user", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<UserRole> userRoles = new ArrayList<>();

    @Builder
    public User(String username, String passwordHash, String fullName, String email, String phoneNumber, String department) {
        this.username = username;
        this.passwordHash = passwordHash;
        this.fullName = fullName;
        this.email = email;
        this.phoneNumber = phoneNumber;
        this.department = department;
        this.status = UserStatus.ACTIVE;
        this.failedLoginAttempts = 0;
        this.plan = SubscriptionPlan.FREE;
        this.billingCycle = BillingCycle.MONTHLY;
        this.passwordChangedAt = LocalDateTime.now();
    }

    // 관리자가 계정 관리에서 거는 잠금. 해제는 unlock().
    // (로그인 실패로는 계정을 잠그지 않는다 — 실패 제한은 LoginThrottle 이 계정+IP 단위로 잠시 막는다)
    public void lock() {
        this.status = UserStatus.LOCKED;
    }

    public void resetFailedLoginAttempts() {
        this.failedLoginAttempts = 0;
    }

    public void recordLoginSuccess() {
        this.failedLoginAttempts = 0;
        this.lastLoginAt = LocalDateTime.now();
    }

    // 본인이 마이페이지에서 고치는 항목. 이메일 중복 검사는 서비스 계층(UserService.updateProfile)에서 한다.
    // 관리자가 부서를 배정·해제한다 (null = 미배정)
    public void changeDepartment(String department) {
        this.department = department;
    }

    // 최근 window 안에 채팅을 폴링했거나 로그인했으면 온라인
    public boolean isOnlineWithin(java.time.Duration window) {
        LocalDateTime seen = lastSeenOrLogin();
        return seen != null && seen.isAfter(LocalDateTime.now().minus(window));
    }

    public void updateProfile(String fullName, String email, String phoneNumber) {
        this.fullName = fullName;
        this.email = email;
        this.phoneNumber = phoneNumber;
    }

    public void changePassword(String newPasswordHash) {
        this.passwordHash = newPasswordHash;
        this.passwordChangedAt = LocalDateTime.now();
    }

    public void unlock() {
        this.status = UserStatus.ACTIVE;
        this.failedLoginAttempts = 0;
    }

    public void subscribe(SubscriptionPlan plan, BillingCycle billingCycle, LocalDateTime at) {
        if (!plan.isPaid()) {
            throw new IllegalArgumentException("유료 플랜(LITE/PRO/SUPER)만 구독할 수 있습니다.");
        }
        // 같은 플랜·주기로 다시 눌렀으면 시작일을 바꾸지 않는다
        if (this.plan != plan || this.billingCycle != billingCycle || this.subscribedAt == null) {
            this.subscribedAt = at;
        }
        this.plan = plan;
        this.billingCycle = billingCycle;
    }

    public void unsubscribe() {
        this.plan = SubscriptionPlan.FREE;
        this.billingCycle = BillingCycle.MONTHLY;
        this.subscribedAt = null;
    }

    public boolean isSubscribed() {
        return plan.isPaid();
    }
}