package com.company.cms.domain.user.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.user.dto.RoleAssignRequest;
import com.company.cms.domain.user.dto.UserSummary;
import com.company.cms.domain.user.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/users")
@RequiredArgsConstructor
public class UserAdminController {

    private final UserService userService;
    private final com.company.cms.domain.audit.AdminAuditService audit;

    private static String roleLabel(String roleName) {
        return switch (roleName) {
            case "ROLE_ADMIN" -> "관리자";
            case "ROLE_MANAGER" -> "팀장";
            case "ROLE_EMPLOYEE" -> "직원";
            case "ROLE_MEMBER" -> "회원";
            default -> roleName;
        };
    }

    @GetMapping
    public ResponseEntity<List<UserSummary>> list(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(userService.listUsers(currentUser.isAdmin()));
    }

    @PostMapping("/{id}/roles")
    public ResponseEntity<Void> assignRole(
            @PathVariable Long id,
            @Valid @RequestBody RoleAssignRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        userService.assignRole(id, request.roleName(), currentUser.isAdmin());
        audit.record(currentUser, roleLabel(request.roleName()) + " 권한 부여", audit.userLabel(id), null);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}/roles/{roleName}")
    public ResponseEntity<Void> revokeRole(
            @PathVariable Long id,
            @PathVariable String roleName,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        userService.revokeRole(id, roleName, currentUser.isAdmin(), currentUser.userId());
        audit.record(currentUser, roleLabel(roleName) + " 권한 회수", audit.userLabel(id),
                "ROLE_EMPLOYEE".equals(roleName) ? "팀장 권한이 있었다면 함께 회수" : null);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        // 지우기 전에 이름을 읽어 둔다
        String label = audit.userLabel(id);
        userService.deleteUser(id, currentUser.userId(), currentUser.isAdmin());
        audit.record(currentUser, "계정 삭제", label, null);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/lock")
    public ResponseEntity<Void> lock(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        userService.lockUser(id, currentUser.userId(), currentUser.isAdmin());
        audit.record(currentUser, "계정 잠금", audit.userLabel(id), null);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/unlock")
    public ResponseEntity<Void> unlock(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        userService.unlockUser(id, currentUser.isAdmin());
        audit.record(currentUser, "계정 잠금 해제", audit.userLabel(id), null);
        return ResponseEntity.noContent().build();
    }
}
