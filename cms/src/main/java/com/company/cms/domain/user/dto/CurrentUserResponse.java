package com.company.cms.domain.user.dto;

import com.company.cms.domain.user.entity.BillingCycle;
import com.company.cms.domain.user.entity.SubscriptionPlan;
import com.company.cms.domain.user.entity.User;

import java.util.Collection;
import java.util.List;

// 로그인한 사람의 프로필. GET /users/me 의 응답이며, 로그인·refresh 응답에도 같은 모양으로 실어
// 프론트가 토큰을 받은 뒤 /users/me 를 한 번 더 부르지 않게 한다.
public record CurrentUserResponse(
        Long userId,
        String username,
        String fullName,
        String email,
        String phoneNumber,
        List<String> roles,
        SubscriptionPlan plan,
        BillingCycle billingCycle,
        boolean subscribed,
        // 구독을 시작하거나 플랜·결제 주기를 바꾼 시각 (미구독이면 null). 마이페이지의 구독 시작일·다음 결제 예정일
        java.time.LocalDateTime subscribedAt,
        // 이번 이용 기간 끝 = 다음 결제(자동 갱신) 예정 시각 (미구독이면 null)
        java.time.LocalDateTime subscriptionEndsAt,
        // 부서 (없으면 null)
        String department
) {

    public static CurrentUserResponse of(Long userId, String username, Collection<String> roles, UserProfile profile) {
        return new CurrentUserResponse(userId, username, profile.fullName(), profile.email(), profile.phoneNumber(),
                List.copyOf(roles), profile.plan(), profile.billingCycle(), profile.subscribed(), profile.subscribedAt(), profile.subscriptionEndsAt(), profile.department());
    }

    public static CurrentUserResponse from(User user, List<String> roles) {
        return new CurrentUserResponse(user.getId(), user.getUsername(), user.getFullName(), user.getEmail(), user.getPhoneNumber(),
                roles, user.getPlan(), user.getBillingCycle(), user.isSubscribed(), user.getSubscribedAt(), user.getSubscriptionEndsAt(), user.getDepartment());
    }
}
