package com.company.cms.domain.stats.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.stats.dto.DashboardStats;
import com.company.cms.domain.stats.service.StatisticsService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/stats")
@RequiredArgsConstructor
public class StatisticsController {

    private final StatisticsService statisticsService;

    @GetMapping("/dashboard")
    public ResponseEntity<DashboardStats> dashboard(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(statisticsService.getDashboardStats(currentUser.isAdmin()));
    }
}
