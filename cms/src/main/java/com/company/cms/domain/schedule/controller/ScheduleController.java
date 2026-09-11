package com.company.cms.domain.schedule.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.schedule.dto.ScheduleRequest;
import com.company.cms.domain.schedule.dto.ScheduleResponse;
import com.company.cms.domain.schedule.service.ScheduleService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

// 인트라넷 일정. /api/intranet/** 은 SecurityConfig 에서 직원·관리자만 통과한다.
@RestController
@RequestMapping("/api/intranet/schedules")
@RequiredArgsConstructor
public class ScheduleController {

    private final ScheduleService scheduleService;

    @GetMapping
    public ResponseEntity<List<ScheduleResponse>> list(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(scheduleService.listBetween(from, to, currentUser.userId(), currentUser.isAdmin()));
    }

    @PostMapping
    public ResponseEntity<ScheduleResponse> create(
            @Valid @RequestBody ScheduleRequest request, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(scheduleService.create(request, currentUser.userId(), currentUser.isAdmin()));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ScheduleResponse> update(
            @PathVariable Long id, @Valid @RequestBody ScheduleRequest request, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(scheduleService.update(id, request, currentUser.userId(), currentUser.isAdmin()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        scheduleService.delete(id, currentUser.userId(), currentUser.isAdmin());
        return ResponseEntity.noContent().build();
    }
}
