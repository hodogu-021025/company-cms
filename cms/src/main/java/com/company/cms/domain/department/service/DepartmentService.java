package com.company.cms.domain.department.service;

import com.company.cms.domain.department.dto.DepartmentGroup;
import com.company.cms.domain.department.dto.DepartmentMember;
import com.company.cms.domain.department.dto.DepartmentResponse;
import com.company.cms.domain.department.dto.OrganizationResponse;
import com.company.cms.domain.department.entity.Department;
import com.company.cms.domain.department.repository.DepartmentRepository;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

// 부서 목록·조직도(직원 전용)와 부서 관리(관리자). 부서와 사용자는 이름 문자열로 이어진다.
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class DepartmentService {

    // 채팅과 같은 온라인 판정 창
    private static final Duration ONLINE_WINDOW = Duration.ofMinutes(2);
    private static final Set<String> STAFF_ROLES = Set.of("ROLE_EMPLOYEE", "ROLE_MANAGER", "ROLE_ADMIN");
    // 팀장 → 관리자 → 그 밖, 같은 등급 안에서는 이름순
    private static final Comparator<DepartmentMember> MEMBER_ORDER = Comparator
            .comparing((DepartmentMember m) -> !m.manager())
            .thenComparing(m -> !m.admin())
            .thenComparing(DepartmentMember::fullName);

    private final DepartmentRepository departmentRepository;
    private final UserRepository userRepository;

    public List<DepartmentResponse> list() {
        return departmentRepository.findAllByOrderByNameAsc().stream().map(DepartmentResponse::from).toList();
    }

    // 조직도: 모든 부서(비어 있어도)와 구성원, 그리고 부서가 없는 직원. 쿼리: 부서(1) + 사용자·역할(1)
    public OrganizationResponse organization() {
        Map<String, List<DepartmentMember>> byName = new LinkedHashMap<>();
        for (Department d : departmentRepository.findAllByOrderByNameAsc()) {
            byName.put(d.getName(), new ArrayList<>());
        }
        List<DepartmentMember> unassigned = new ArrayList<>();
        for (User user : userRepository.findAllWithRoles()) {
            if (!isStaff(user)) continue;
            DepartmentMember member = DepartmentMember.from(user, ONLINE_WINDOW);
            List<DepartmentMember> bucket = user.getDepartment() == null ? null : byName.get(user.getDepartment());
            if (bucket == null) unassigned.add(member);
            else bucket.add(member);
        }
        List<DepartmentGroup> groups = new ArrayList<>();
        for (Department d : departmentRepository.findAllByOrderByNameAsc()) {
            List<DepartmentMember> members = byName.get(d.getName());
            members.sort(MEMBER_ORDER);
            groups.add(new DepartmentGroup(d.getId(), d.getName(), members));
        }
        unassigned.sort(MEMBER_ORDER);
        return new OrganizationResponse(groups, unassigned);
    }

    // 내 부서와 구성원. 부서가 없으면 null
    public DepartmentGroup mine(Long userId) {
        User me = userRepository.findById(userId).orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        if (me.getDepartment() == null) return null;
        return organization().departments().stream()
                .filter(g -> g.name().equals(me.getDepartment()))
                .findFirst()
                .orElse(null);
    }

    @Transactional
    public DepartmentResponse create(String name, boolean isAdmin) {
        assertAdmin(isAdmin);
        String cleaned = name.strip();
        if (departmentRepository.existsByName(cleaned)) {
            throw new IllegalArgumentException("이미 있는 부서 이름입니다: " + cleaned);
        }
        return DepartmentResponse.from(departmentRepository.save(new Department(cleaned)));
    }

    // 이름 변경: 그 부서 사람들의 부서 문자열도 함께 바꾼다 (휴가 승인의 부서 비교가 계속 맞도록)
    @Transactional
    public DepartmentResponse rename(Long id, String name, boolean isAdmin) {
        assertAdmin(isAdmin);
        Department department = find(id);
        String cleaned = name.strip();
        if (cleaned.equals(department.getName())) return DepartmentResponse.from(department);
        if (departmentRepository.existsByName(cleaned)) {
            throw new IllegalArgumentException("이미 있는 부서 이름입니다: " + cleaned);
        }
        String old = department.getName();
        department.rename(cleaned);
        departmentRepository.flush();
        userRepository.renameDepartment(old, cleaned);
        return DepartmentResponse.from(department);
    }

    // 사람이 남아 있는 부서는 지울 수 없다 (먼저 다른 부서로 옮기거나 미배정으로)
    @Transactional
    public void delete(Long id, boolean isAdmin) {
        assertAdmin(isAdmin);
        Department department = find(id);
        long members = userRepository.countByDepartment(department.getName());
        if (members > 0) {
            throw new IllegalArgumentException("부서에 " + members + "명이 있어 지울 수 없습니다. 먼저 다른 부서로 옮겨주세요.");
        }
        departmentRepository.delete(department);
    }

    // 사용자 부서 배정. departmentId 가 null 이면 미배정
    @Transactional
    public void assign(Long userId, Long departmentId, boolean isAdmin) {
        assertAdmin(isAdmin);
        User user = userRepository.findById(userId).orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        user.changeDepartment(departmentId == null ? null : find(departmentId).getName());
    }

    private Department find(Long id) {
        return departmentRepository.findById(id).orElseThrow(() -> new EntityNotFoundException("부서를 찾을 수 없습니다."));
    }

    private static boolean isStaff(User user) {
        for (UserRole ur : user.getUserRoles()) {
            if (STAFF_ROLES.contains(ur.getRole().getRoleName())) return true;
        }
        return false;
    }

    private static void assertAdmin(boolean isAdmin) {
        if (!isAdmin) throw new AccessDeniedException("관리자만 할 수 있습니다.");
    }
}
