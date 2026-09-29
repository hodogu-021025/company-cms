package com.company.cms.domain.attendance.controller;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.attendance.dto.CorrectionDtos;
import com.company.cms.domain.attendance.service.AttendanceCorrectionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

// 근태 정정 요청. 직원은 요청·취소하고, 같은 부서 팀장이나 관리자가 승인·반려한다
@RestController
@RequestMapping("/api/intranet/attendance/corrections")
@RequiredArgsConstructor
public class AttendanceCorrectionController {

    private final AttendanceCorrectionService correctionService;

    @PostMapping
    public ResponseEntity<CorrectionDtos.Response> create(@RequestBody CorrectionDtos.CreateRequest request,
                                                          @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.status(HttpStatus.CREATED).body(correctionService.create(me.userId(), request));
    }

    @GetMapping("/mine")
    public ResponseEntity<PageResponse<CorrectionDtos.Response>> mine(@RequestParam(defaultValue = "0") int page,
                                                                      @RequestParam(defaultValue = "10") int size,
                                                                      @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(correctionService.mine(me.userId(), page, size));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> cancel(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser me) {
        correctionService.cancel(me.userId(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/approvals")
    public ResponseEntity<List<CorrectionDtos.Response>> approvals(@AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(correctionService.approvals(me));
    }

    @PostMapping("/{id}/approve")
    public ResponseEntity<CorrectionDtos.Response> approve(@PathVariable Long id, @RequestBody(required = false) CorrectionDtos.DecideRequest body,
                                                           @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(correctionService.approve(me, id, body == null ? null : body.note()));
    }

    @PostMapping("/{id}/reject")
    public ResponseEntity<CorrectionDtos.Response> reject(@PathVariable Long id, @RequestBody(required = false) CorrectionDtos.DecideRequest body,
                                                          @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(correctionService.reject(me, id, body == null ? null : body.note()));
    }
}
