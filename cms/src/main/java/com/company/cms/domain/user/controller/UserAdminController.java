package com.company.cms.domain.user.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.user.dto.RoleAssignRequest;
import com.company.cms.domain.user.dto.UserCreateRequest;
import com.company.cms.domain.user.dto.UserSummary;
import com.company.cms.domain.user.service.UserService;
import jakarta.validation.Valid;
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
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/users")
@RequiredArgsConstructor
public class UserAdminController {

    private final UserService userService;

    @GetMapping
    public ResponseEntity<List<UserSummary>> list(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(userService.listUsers(currentUser.isAdmin()));
    }

    @PostMapping
    public ResponseEntity<Map<String, Long>> create(
            @Valid @RequestBody UserCreateRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        Long userId = userService.createUser(
                request.username(), request.password(), request.fullName(), request.email(),
                request.department(), request.roleNames(), currentUser.isAdmin());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("userId", userId));
    }

    @PostMapping("/{id}/roles")
    public ResponseEntity<Void> assignRole(
            @PathVariable Long id,
            @Valid @RequestBody RoleAssignRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        userService.assignRole(id, request.roleName(), currentUser.isAdmin());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}/roles/{roleName}")
    public ResponseEntity<Void> revokeRole(
            @PathVariable Long id,
            @PathVariable String roleName,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        userService.revokeRole(id, roleName, currentUser.isAdmin());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        userService.deleteUser(id, currentUser.userId(), currentUser.isAdmin());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/lock")
    public ResponseEntity<Void> lock(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        userService.lockUser(id, currentUser.userId(), currentUser.isAdmin());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/unlock")
    public ResponseEntity<Void> unlock(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser currentUser) {
        userService.unlockUser(id, currentUser.isAdmin());
        return ResponseEntity.noContent().build();
    }
}
