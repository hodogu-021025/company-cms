package com.company.cms.domain.user.controller;

import com.company.cms.domain.user.dto.EmailCodeRequest;
import com.company.cms.domain.user.dto.EmailVerifyRequest;
import com.company.cms.domain.user.dto.FindIdRequest;
import com.company.cms.domain.user.dto.PasswordResetCodeRequest;
import com.company.cms.domain.user.dto.PasswordResetRequest;
import com.company.cms.domain.user.dto.LoginRequest;
import com.company.cms.domain.user.dto.SignupRequest;
import com.company.cms.domain.user.dto.TokenResponse;
import com.company.cms.domain.user.service.AccountRecoveryService;
import com.company.cms.domain.user.service.AuthService;
import com.company.cms.domain.user.service.EmailVerificationService;
import com.company.cms.domain.user.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final UserService userService;
    private final EmailVerificationService emailVerificationService;
    private final AccountRecoveryService accountRecoveryService;

    // Secure 쿠키는 HTTPS(또는 localhost)에서만 브라우저가 저장한다. 로컬 개발 중 --host로 켠
    // 프론트에 휴대폰 등 다른 기기가 사설 IP(http://192.168.x.x)로 접속하면 진짜 HTTP라서
    // Secure 쿠키가 아예 저장되지 않아 로그인 유지가 깨진다. 그래서 로컬 프로필에서만 끌 수 있게
    // 설정값으로 뺐다 - 배포 환경(application.yml 기본값 true)에서는 그대로 HTTPS 전제를 유지한다.
    @Value("${app.cookie-secure:true}")
    private boolean cookieSecure;

    // 쿠키 수명은 리프레시 토큰 만료와 같은 설정값에서 가져온다. 따로 박아두면 한쪽만 바꿨을 때
    // 토큰은 살아 있는데 쿠키가 먼저 사라지거나(또는 그 반대) 하는 어긋남이 생긴다.
    @Value("${jwt.refresh-token-expiration}")
    private long refreshTokenExpirationMs;

    @PostMapping("/signup")
    public ResponseEntity<Map<String, Long>> signup(@Valid @RequestBody SignupRequest request) {
        Long userId = userService.signup(request.username(), request.password(), request.fullName(), request.phoneNumber(), request.email(),
                request.emailVerificationToken());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("userId", userId));
    }

    // 회원가입 이메일 인증 1단계: 코드 발송. 이미 가입된 이메일이어도 같은 답을 돌려준다 (가입 여부가 새지 않게)
    @PostMapping("/email/send-code")
    public ResponseEntity<Map<String, String>> sendEmailCode(@Valid @RequestBody EmailCodeRequest request, HttpServletRequest http) {
        emailVerificationService.sendCode(request.email(), http.getRemoteAddr());
        return ResponseEntity.ok(Map.of("message", "인증코드를 보냈습니다.\n메일함을 확인해주세요."));
    }

    // 2단계: 코드 확인. 맞으면 가입 요청에 실을 토큰을 준다
    @PostMapping("/email/verify")
    public ResponseEntity<Map<String, String>> verifyEmailCode(@Valid @RequestBody EmailVerifyRequest request, HttpServletRequest http) {
        return ResponseEntity.ok(Map.of("token", emailVerificationService.verify(request.email(), request.code(),
                com.company.cms.domain.user.entity.VerificationPurpose.SIGNUP, http.getRemoteAddr())));
    }

    // 아이디 찾기: 가입된 이메일이면 아이디를 메일로 보낸다. 가입 여부는 답에 드러나지 않는다
    @PostMapping("/find-id")
    public ResponseEntity<Map<String, String>> findId(@Valid @RequestBody FindIdRequest request, HttpServletRequest http) {
        accountRecoveryService.sendUsernameReminder(request.email(), http.getRemoteAddr());
        return ResponseEntity.ok(Map.of("message", "가입된 이메일이면 아이디를 보냈습니다.\n메일함을 확인해주세요."));
    }

    // 비밀번호 재설정 1단계: 아이디와 이메일이 맞으면 인증코드를 보낸다 (안 맞아도 같은 답)
    @PostMapping("/password/send-code")
    public ResponseEntity<Map<String, String>> sendPasswordResetCode(@Valid @RequestBody PasswordResetCodeRequest request, HttpServletRequest http) {
        accountRecoveryService.sendPasswordResetCode(request.username(), request.email(), http.getRemoteAddr());
        return ResponseEntity.ok(Map.of("message", "아이디와 이메일이 맞으면 인증코드를 보냈습니다.\n메일함을 확인해주세요."));
    }

    // 2단계: 코드 확인 → 재설정 토큰
    @PostMapping("/password/verify")
    public ResponseEntity<Map<String, String>> verifyPasswordResetCode(@Valid @RequestBody EmailVerifyRequest request, HttpServletRequest http) {
        return ResponseEntity.ok(Map.of("token", accountRecoveryService.verifyPasswordResetCode(request.email(), request.code(), http.getRemoteAddr())));
    }

    // 3단계: 새 비밀번호로 바꾼다
    @PostMapping("/password/reset")
    public ResponseEntity<Map<String, String>> resetPassword(@Valid @RequestBody PasswordResetRequest request) {
        accountRecoveryService.resetPassword(request.email(), request.token(), request.newPassword());
        return ResponseEntity.ok(Map.of("message", "비밀번호가 바뀌었습니다.\n새 비밀번호로 로그인해주세요."));
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@Valid @RequestBody LoginRequest request,
                                                     HttpServletRequest httpRequest, HttpServletResponse response) {
        // 프록시 뒤의 실제 접속 IP (forward-headers-strategy: framework 가 X-Forwarded-For 로 바꿔 둔다.
        // 브라우저가 보낸 Forwarded·X-Forwarded-Host 등은 앞단 Caddy·nginx 가 지운다: deploy/Caddyfile, deploy/nginx.conf)
        TokenResponse tokens = authService.login(request, httpRequest.getRemoteAddr());
        setRefreshCookie(response, tokens.refreshToken(), tokens.persistent());
        return ResponseEntity.ok(Map.of("accessToken", tokens.accessToken(), "user", tokens.user()));
    }

    @PostMapping("/refresh")
    public ResponseEntity<Map<String, Object>> refresh(
            @CookieValue(value = "refreshToken", required = false) String refreshToken,
            HttpServletResponse response) {
        if (refreshToken == null) {
            throw new BadCredentialsException("리프레시 토큰이 없습니다.");
        }

        TokenResponse tokens = authService.refresh(refreshToken);
        setRefreshCookie(response, tokens.refreshToken(), tokens.persistent());
        return ResponseEntity.ok(Map.of("accessToken", tokens.accessToken(), "user", tokens.user()));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @CookieValue(value = "refreshToken", required = false) String refreshToken,
            HttpServletResponse response) {
        // 서버에 남긴 그 로그인 유지 토큰 계열을 폐기하고(RefreshTokenService), 브라우저의 쿠키도 지운다
        authService.logout(refreshToken);
        clearRefreshCookie(response);
        return ResponseEntity.noContent().build();
    }

    private void clearRefreshCookie(HttpServletResponse response) {
        ResponseCookie expiredCookie = ResponseCookie.from("refreshToken", "")
                .httpOnly(true)
                .secure(cookieSecure)
                .path("/")
                .maxAge(0)
                .sameSite("Strict")
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, expiredCookie.toString());
    }

    // persistent=false(자동 로그인 끔)면 Max-Age 없는 세션 쿠키로 준다 — 브라우저를 닫으면 사라진다 (공용 PC 에서 다음 사람이 이어받지 않게)
    private void setRefreshCookie(HttpServletResponse response, String refreshToken, boolean persistent) {
        // SameSite=Strict 전제: 배포 시 nginx가 프론트(정적 파일)와 /api를 같은 도메인으로 묶는다.
        // 프론트/백엔드가 서로 다른 도메인(예: Vercel + 별도 API 서버)으로 배포되면 Strict(및 Lax)에서 쿠키가
        // 아예 전송되지 않아 refresh가 깨지므로, 그 경우 SameSite=None; Secure로 바꾸고 CSRF 방어를 별도로 추가해야 함.
        ResponseCookie.ResponseCookieBuilder builder = ResponseCookie.from("refreshToken", refreshToken)
                .httpOnly(true)
                .secure(cookieSecure)
                .path("/")
                .sameSite("Strict");
        if (persistent) {
            builder.maxAge(Duration.ofMillis(refreshTokenExpirationMs));
        }
        response.addHeader(HttpHeaders.SET_COOKIE, builder.build().toString());
    }
}
