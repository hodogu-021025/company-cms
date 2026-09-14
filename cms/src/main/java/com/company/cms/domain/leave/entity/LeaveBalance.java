package com.company.cms.domain.leave.entity;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

// 한 사람의 한 해 연차. granted 는 부여, used 는 최종 승인된 연차·반차의 합
@Entity
@Table(name = "leave_balances")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class LeaveBalance {

    @EmbeddedId
    private LeaveBalanceId id;

    @Column(name = "granted", nullable = false, precision = 4, scale = 1)
    private BigDecimal granted;

    @Column(name = "used", nullable = false, precision = 4, scale = 1)
    private BigDecimal used;

    public LeaveBalance(Long userId, int year, BigDecimal granted) {
        this.id = new LeaveBalanceId(userId, year);
        this.granted = granted;
        this.used = BigDecimal.ZERO;
    }

    public void use(BigDecimal days) {
        this.used = this.used.add(days);
    }

    // 승인된 휴가를 취소하면 돌려준다
    public void refund(BigDecimal days) {
        this.used = this.used.subtract(days).max(BigDecimal.ZERO);
    }
}
