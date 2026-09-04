package com.company.cms.domain.user.repository;

import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.entity.UserRoleId;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRoleRepository extends JpaRepository<UserRole, UserRoleId> {
}
