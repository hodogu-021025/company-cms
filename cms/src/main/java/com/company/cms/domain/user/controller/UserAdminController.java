package com.company.cms.domain.user.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.user.entity.RoleTier;
import com.company.cms.domain.user.dto.UserSummary;
import com.company.cms.domain.user.service.UserService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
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

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/users")
@RequiredArgsConstructor
public class UserAdminController {

    private final UserService userService;
    private final com.company.cms.domain.audit.AdminAuditService audit;

    public record TierChangeRequest(@NotNull(message = "권한 등급을 골라주세요.") RoleTier tier) {
    }

    @GetMapping
    public ResponseEntity<List<UserSummary>> list(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(userService.listUsers(currentUser.isAdmin()));
    }

    // 권한 등급 변경: 회원·직원·팀장·관리자 중 하나로 맞춘다. 관리 기록에는 "직원 → 팀장" 처럼 남긴다
    @PutMapping("/{id}/tier")
    public ResponseEntity<Void> changeTier(
            @PathVariable Long id,
            @Valid @RequestBody TierChangeRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        RoleTier before = userService.changeTier(id, request.tier(), currentUser.isAdmin(), currentUser.userId());
        audit.record(currentUser, "권한 변경", audit.userLabel(id), before.label() + " → " + request.tier().label());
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
