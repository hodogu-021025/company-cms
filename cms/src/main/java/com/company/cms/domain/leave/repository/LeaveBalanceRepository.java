package com.company.cms.domain.leave.repository;

import com.company.cms.domain.leave.entity.LeaveBalance;
import com.company.cms.domain.leave.entity.LeaveBalanceId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LeaveBalanceRepository extends JpaRepository<LeaveBalance, LeaveBalanceId> {

    List<LeaveBalance> findAllByIdUserId(Long userId);
}
