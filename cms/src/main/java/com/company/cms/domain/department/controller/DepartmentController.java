package com.company.cms.domain.department.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.department.dto.DepartmentGroup;
import com.company.cms.domain.department.dto.DepartmentResponse;
import com.company.cms.domain.department.dto.OrganizationResponse;
import com.company.cms.domain.department.service.DepartmentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

// 인트라넷 부서 메뉴(내 부서·조직도). /api/intranet/** 은 직원·관리자만.
@RestController
@RequestMapping("/api/intranet/departments")
@RequiredArgsConstructor
public class DepartmentController {

    private final DepartmentService departmentService;

    @GetMapping
    public ResponseEntity<List<DepartmentResponse>> list() {
        return ResponseEntity.ok(departmentService.list());
    }

    @GetMapping("/organization")
    public ResponseEntity<OrganizationResponse> organization() {
        return ResponseEntity.ok(departmentService.organization(false));
    }

    // 내 부서. 부서가 없으면 본문 없이 204
    @GetMapping("/mine")
    public ResponseEntity<DepartmentGroup> mine(@AuthenticationPrincipal AuthenticatedUser me) {
        DepartmentGroup group = departmentService.mine(me.userId());
        return group == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(group);
    }
}
