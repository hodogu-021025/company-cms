package com.company.cms.domain.user.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.user.dto.AccountWithdrawalRequest;
import com.company.cms.domain.user.dto.PasswordChangeRequest;
import com.company.cms.domain.user.dto.ProfileUpdateRequest;
import com.company.cms.domain.user.dto.SubscribeRequest;
import com.company.cms.domain.user.dto.CurrentUserResponse;
import com.company.cms.domain.user.dto.UserProfile;
import com.company.cms.domain.user.service.AuthService;
import com.company.cms.domain.user.service.UserService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final AuthService authService;
    private final UserService userService;

    // AuthController와 같은 이유: 로컬 --host 테스트(사설 IP, HTTP)에서는 Secure 쿠키를 다룰 수 없다.
    @Value("${app.cookie-secure:true}")
    private boolean cookieSecure;

    @GetMapping("/me")
    public ResponseEntity<CurrentUserResponse> me(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        UserProfile profile = userService.getProfile(currentUser.userId());
        return ResponseEntity.ok(CurrentUserResponse.of(currentUser.userId(), currentUser.username(), currentUser.roles(), profile));
    }

    // 마이페이지 "내 정보 수정": 이름·이메일·연락처만. 응답은 프론트가 GET /me 로 다시 읽어 헤더까지 갱신한다.
    @PutMapping("/me")
    public ResponseEntity<Void> updateProfile(
            @Valid @RequestBody ProfileUpdateRequest request, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        userService.updateProfile(currentUser.userId(), request.fullName(), request.email(), request.phoneNumber(), request.emailVerificationToken(), request.currentPassword());
        return ResponseEntity.noContent().build();
    }

    // 구독은 고객(회원) 계정의 일이다. 직원·팀장·관리자는 화면에서도 "모든 기능 이용 가능"으로 버튼을 숨긴다
    private static void assertCustomer(AuthenticatedUser user) {
        if (user.isEmployee() || user.isManager()) {
            throw new org.springframework.security.access.AccessDeniedException("직원·관리자 계정은 구독을 바꿀 수 없습니다.");
        }
    }

    @PostMapping("/me/subscribe")
    public ResponseEntity<Void> subscribe(
            @Valid @RequestBody SubscribeRequest request, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        assertCustomer(currentUser);
        userService.subscribe(currentUser.userId(), request.plan(), request.billingCycleOrDefault());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/me/unsubscribe")
    public ResponseEntity<Void> unsubscribe(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        assertCustomer(currentUser);
        userService.unsubscribe(currentUser.userId());
        return ResponseEntity.noContent().build();
    }

    // 계정 탈퇴. 지운 뒤 리프레시 쿠키도 비워 이 브라우저의 로그인을 끝낸다
    @DeleteMapping("/me")
    public ResponseEntity<Void> withdraw(
            @Valid @RequestBody AccountWithdrawalRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            HttpServletResponse response) {
        userService.withdraw(currentUser.userId(), currentUser.isEmployee(), request.password());
        response.addHeader(HttpHeaders.SET_COOKIE, expiredRefreshCookie().toString());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/me/password")
    public ResponseEntity<Void> changePassword(
            @Valid @RequestBody PasswordChangeRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            HttpServletResponse response) {
        authService.changePassword(currentUser.userId(), request.currentPassword(), request.newPassword());

        // 현재 브라우저의 리프레시 토큰도 즉시 폐기해서, 비밀번호를 바꾼 본인도 다시 로그인해야 하도록 한다.
        // (다른 곳에서 탈취되어 쓰이던 토큰은 AuthService.refresh()의 passwordChangedAt 검사가 막아준다.)
        response.addHeader(HttpHeaders.SET_COOKIE, expiredRefreshCookie().toString());

        return ResponseEntity.noContent().build();
    }

    private ResponseCookie expiredRefreshCookie() {
        return ResponseCookie.from("refreshToken", "")
                .httpOnly(true)
                .secure(cookieSecure)
                .path("/")
                .maxAge(0)
                .sameSite("Strict")
                .build();
    }
}
