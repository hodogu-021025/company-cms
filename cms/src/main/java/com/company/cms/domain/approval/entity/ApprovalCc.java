package com.company.cms.domain.approval.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

// 참조자 한 명 (이름은 붙인 때의 것)
@Embeddable
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ApprovalCc {

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "user_name", length = 50, nullable = false)
    private String userName;

    public ApprovalCc(Long userId, String userName) {
        this.userId = userId;
        this.userName = userName;
    }
}
