package com.company.cms.domain.department.repository;

import com.company.cms.domain.department.entity.Department;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface DepartmentRepository extends JpaRepository<Department, Long> {

    Optional<Department> findByName(String name);

    // 그 사용자가 속한 부서. 사용자 행을 읽지 않고 부서 이름을 하위 쿼리로 맞춘다 (부서가 없거나 사용자가 없으면 빈 값)
    @Query("SELECT d FROM Department d WHERE d.name = (SELECT u.department FROM User u WHERE u.id = :userId)")
    Optional<Department> findByMemberUserId(@Param("userId") Long userId);

    boolean existsByName(String name);

    List<Department> findAllByOrderByNameAsc();
}
