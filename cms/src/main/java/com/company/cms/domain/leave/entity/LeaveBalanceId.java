package com.company.cms.domain.leave.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.AccessLevel;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.io.Serializable;

@Embeddable
@Getter
@EqualsAndHashCode
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class LeaveBalanceId implements Serializable {

    @Column(name = "user_id")
    private Long userId;

    @Column(name = "leave_year")
    private int year;

    public LeaveBalanceId(Long userId, int year) {
        this.userId = userId;
        this.year = year;
    }
}
