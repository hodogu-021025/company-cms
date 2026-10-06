package com.company.cms.domain.audit;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

// 관리 기록 한 줄 (V54). 바꾼 사람·대상은 그때의 이름으로 적어 두어, 계정이 지워져도 읽을 수 있다
@Entity
@Table(name = "admin_audit_logs")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AdminAuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "audit_id")
    private Long id;

    @Column(name = "actor_id")
    private Long actorId;

    @Column(name = "actor_name", length = 120, nullable = false)
    private String actorName;

    @Column(name = "action", length = 50, nullable = false)
    private String action;

    @Column(name = "target", length = 200, nullable = false)
    private String target;

    @Column(name = "detail", length = 500)
    private String detail;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public AdminAuditLog(Long actorId, String actorName, String action, String target, String detail, LocalDateTime createdAt) {
        this.actorId = actorId;
        this.actorName = actorName;
        this.action = action;
        this.target = target;
        this.detail = detail;
        this.createdAt = createdAt;
    }
}
