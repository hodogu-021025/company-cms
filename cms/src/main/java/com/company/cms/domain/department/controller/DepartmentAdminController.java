package com.company.cms.domain.department.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.department.dto.AssignDepartmentInput;
import com.company.cms.domain.department.dto.DepartmentInput;
import com.company.cms.domain.department.dto.DepartmentResponse;
import com.company.cms.domain.department.dto.OrganizationResponse;
import com.company.cms.domain.department.service.DepartmentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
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
import org.springframework.web.bind.annotation.RestController;

// 부서 관리(관리자). /api/admin/** 은 SecurityConfig 에서 관리자만 통과하고, 서비스가 한 번 더 확인한다.
@RestController
@RequestMapping("/api/admin/departments")
@RequiredArgsConstructor
public class DepartmentAdminController {

    private final DepartmentService departmentService;

    // 부서 관리 화면의 조직도: 잠긴·비활성 계정과 미배정 직원까지
    @GetMapping("/organization")
    public ResponseEntity<OrganizationResponse> organization(@AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(departmentService.adminOrganization(me.isAdmin()));
    }

    @PostMapping
    public ResponseEntity<DepartmentResponse> create(@Valid @RequestBody DepartmentInput input, @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.status(HttpStatus.CREATED).body(departmentService.create(input.name(), me.isAdmin()));
    }

    @PutMapping("/{id}")
    public ResponseEntity<DepartmentResponse> rename(@PathVariable Long id, @Valid @RequestBody DepartmentInput input, @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(departmentService.rename(id, input.name(), me.isAdmin()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser me) {
        departmentService.delete(id, me.isAdmin());
        return ResponseEntity.noContent().build();
    }

    // 사용자 부서 배정 (departmentId null = 미배정)
    @PutMapping("/users/{userId}")
    public ResponseEntity<Void> assign(@PathVariable Long userId, @RequestBody AssignDepartmentInput input, @AuthenticationPrincipal AuthenticatedUser me) {
        departmentService.assign(userId, input.departmentId(), me.isAdmin());
        return ResponseEntity.noContent().build();
    }
}
