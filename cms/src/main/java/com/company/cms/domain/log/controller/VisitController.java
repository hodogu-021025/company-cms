package com.company.cms.domain.log.controller;

import com.company.cms.domain.log.service.AccessLogService;
import com.company.cms.domain.user.service.SendRateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.List;
import java.util.regex.Pattern;

// 방문 신호: 화면이 공개 페이지를 열 때 한 번 보낸다 (로그인하지 않은 방문자도). 관리자 통계의 방문자 수가 이걸로 센다.
// 언제나 204 로 답하고, 남기지 않을 신호(직원 화면·봇·형식이 틀린 경로·너무 잦은 신호)는 조용히 버린다
@RestController
@RequestMapping("/api/visits")
@RequiredArgsConstructor
public class VisitController {

    // 직원 업무 화면은 방문으로 세지 않는다 (화면도 보내지 않지만 서버에서 한 번 더 거른다)
    private static final List<String> STAFF_PREFIXES = List.of("/intranet", "/admin", "/board");
    // 화면 경로 (한글 등은 %XX 로 인코딩돼 온다)
    private static final Pattern PATH = Pattern.compile("^/[A-Za-z0-9/_\\-.%]{0,200}$");
    private static final Pattern BOT = Pattern.compile("(?i)bot|crawl|spider|slurp|headless|preview");
    // 한 곳(IP)에서 한 시간에 남길 수 있는 방문 신호 수 (일부러 많이 보내 통계를 부풀리지 못하게)
    private final SendRateLimiter limiter = new SendRateLimiter(300, Duration.ofHours(1));

    private final AccessLogService accessLogService;

    public record VisitRequest(String path) {
    }

    @PostMapping
    public ResponseEntity<Void> visit(@RequestBody(required = false) VisitRequest request, HttpServletRequest http) {
        String path = request == null ? null : request.path();
        String userAgent = http.getHeader("User-Agent");
        if (path != null && PATH.matcher(path).matches() && !isStaffPath(path) && !path.startsWith("/api/") && !path.equals("/error")
                && (userAgent == null || !BOT.matcher(userAgent).find())
                && limiter.tryAcquire(http.getRemoteAddr())) {
            accessLogService.record(http.getRemoteAddr(), userAgent, path);
        }
        return ResponseEntity.noContent().build();
    }

    static boolean isStaffPath(String path) {
        return STAFF_PREFIXES.stream().anyMatch(prefix -> path.equals(prefix) || path.startsWith(prefix + "/"));
    }
}
