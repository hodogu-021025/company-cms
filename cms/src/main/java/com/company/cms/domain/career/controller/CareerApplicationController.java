package com.company.cms.domain.career.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.career.dto.AptitudeSubmitRequest;
import com.company.cms.domain.career.dto.AptitudeTestView;
import com.company.cms.domain.career.dto.CareerApplicationRequest;
import com.company.cms.domain.career.dto.MyApplicationResponse;
import com.company.cms.domain.career.service.AptitudeTestService;
import com.company.cms.domain.career.service.CareerApplicationService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

// 채용 지원 접수. 로그인한 회원만 보낼 수 있고, 지원자 정보는 계정에서 가져온다
@RestController
@RequestMapping("/api/careers/applications")
@RequiredArgsConstructor
public class CareerApplicationController {

    private final CareerApplicationService service;
    private final AptitudeTestService testService;

    // 적성검사: 화면 상태(안내 / 진행 중 문항·남은 시간 / 결과). 본인 지원서만
    @GetMapping("/{id}/test")
    public ResponseEntity<AptitudeTestView> test(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(testService.view(id, currentUser.userId()));
    }

    // 응시 시작 (30분 타이머가 이때 시작된다). 이미 시작했으면 같은 문항을 다시 준다
    @PostMapping("/{id}/test/start")
    public ResponseEntity<AptitudeTestView> startTest(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(testService.start(id, currentUser.userId()));
    }

    // 답안 제출 → 채점 결과 (한 번만)
    @PostMapping("/{id}/test/submit")
    public ResponseEntity<AptitudeTestView> submitTest(@PathVariable Long id, @Valid @RequestBody AptitudeSubmitRequest request,
                                                       @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(testService.submit(id, currentUser.userId(), request.answers()));
    }

    // 지원현황: 내 지원서 목록
    @GetMapping("/mine")
    public ResponseEntity<List<MyApplicationResponse>> mine(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(service.listMine(currentUser.userId()));
    }

    @PostMapping
    public ResponseEntity<Map<String, Long>> submit(
            @Valid @RequestPart("request") CareerApplicationRequest request,
            @RequestPart(value = "file", required = false) MultipartFile file,
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            HttpServletRequest http) {
        Long id = service.submit(request, file, currentUser.userId(), http.getRemoteAddr());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("applicationId", id));
    }
}
