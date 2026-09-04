package com.company.cms.domain.user.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.user.dto.PasswordChangeRequest;
import com.company.cms.domain.user.service.AuthService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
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

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> me(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(Map.of(
                "userId", currentUser.userId(),
                "username", currentUser.username(),
                "roles", currentUser.roles()
        ));
    }

    @PutMapping("/me/password")
    public ResponseEntity<Void> changePassword(
            @Valid @RequestBody PasswordChangeRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            HttpServletResponse response) {
        authService.changePassword(currentUser.userId(), request.currentPassword(), request.newPassword());

        // 현재 브라우저의 리프레시 토큰도 즉시 폐기해서, 비밀번호를 바꾼 본인도 다시 로그인해야 하도록 한다.
        // (다른 곳에서 탈취되어 쓰이던 토큰은 AuthService.refresh()의 passwordChangedAt 검사가 막아준다.)
        ResponseCookie expiredCookie = ResponseCookie.from("refreshToken", "")
                .httpOnly(true)
                .secure(true)
                .path("/")
                .maxAge(0)
                .sameSite("Strict")
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, expiredCookie.toString());

        return ResponseEntity.noContent().build();
    }
}
