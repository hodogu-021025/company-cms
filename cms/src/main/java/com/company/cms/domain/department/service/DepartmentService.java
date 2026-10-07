package com.company.cms.domain.department.service;

import com.company.cms.domain.department.dto.DepartmentGroup;
import com.company.cms.domain.department.dto.DepartmentMember;
import com.company.cms.domain.department.dto.DepartmentMemberRow;
import com.company.cms.domain.department.dto.DepartmentResponse;
import com.company.cms.domain.department.dto.OrganizationResponse;
import com.company.cms.domain.department.entity.Department;
import com.company.cms.domain.department.repository.DepartmentRepository;
import com.company.cms.domain.post.repository.PostRepository;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import com.company.cms.domain.user.service.UserDepartmentLookup;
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

    public static final String STAFF_ONLY_MESSAGE = "직원 계정에만 부서를 배정할 수 있습니다.";

    private final DepartmentRepository departmentRepository;
    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final PostRepository postRepository;
    private final UserDepartmentLookup departmentLookup;
    private final com.company.cms.domain.approval.repository.ApprovalDocumentRepository approvalDocumentRepository;
    private final org.springframework.context.ApplicationEventPublisher eventPublisher;

    public List<DepartmentResponse> list() {
        return departmentRepository.findAllByOrderByNameAsc().stream().map(DepartmentResponse::from).toList();
    }

    // 조직도: 모든 부서(비어 있어도)와 구성원. 쿼리: 부서(1) + 직원 역할 행(1).
    // 직원용(forAdmin=false)은 사용 중인 계정만 싣고 미배정 목록은 비운다 (화면이 그리지 않는 사람의 연락처를 보내지 않는다).
    // 부서 관리용(forAdmin=true)은 잠긴·비활성 계정과 미배정 직원까지 싣는다
    public OrganizationResponse adminOrganization(boolean isAdmin) {
        assertAdmin(isAdmin);
        return organization(true);
    }

    public OrganizationResponse organization(boolean forAdmin) {
        List<Department> departments = departmentRepository.findAllByOrderByNameAsc();
        Map<String, List<DepartmentMember>> byName = new LinkedHashMap<>();
        for (Department d : departments) {
            byName.put(d.getName(), new ArrayList<>());
        }
        List<DepartmentMember> unassigned = new ArrayList<>();
        List<DepartmentMemberRow> rows = forAdmin ? userRepository.findAllStaffMemberRows(STAFF_ROLES) : userRepository.findStaffMemberRows(STAFF_ROLES);
        for (List<DepartmentMemberRow> person : groupByUser(rows)) {
            DepartmentMember member = DepartmentMember.fromRows(person, ONLINE_WINDOW);
            String department = person.get(0).department();
            List<DepartmentMember> bucket = department == null ? null : byName.get(department);
            if (bucket == null) unassigned.add(member);
            else bucket.add(member);
        }
        List<DepartmentGroup> groups = new ArrayList<>();
        for (Department d : departments) {
            List<DepartmentMember> members = byName.get(d.getName());
            members.sort(MEMBER_ORDER);
            groups.add(new DepartmentGroup(d.getId(), d.getName(), members));
        }
        unassigned.sort(MEMBER_ORDER);
        return new OrganizationResponse(groups, forAdmin ? unassigned : List.of());
    }

    // 내 부서와 구성원. 부서가 없으면 null. 쿼리: 내 부서(1) + 그 부서 직원 역할 행(1) — 조직도 전체를 만들지 않는다
    public DepartmentGroup mine(Long userId) {
        Department department = departmentRepository.findByMemberUserId(userId).orElse(null);
        if (department == null) return null;
        List<DepartmentMember> members = new ArrayList<>();
        for (List<DepartmentMemberRow> person : groupByUser(userRepository.findStaffMemberRowsByDepartment(STAFF_ROLES, department.getName()))) {
            members.add(DepartmentMember.fromRows(person, ONLINE_WINDOW));
        }
        members.sort(MEMBER_ORDER);
        return new DepartmentGroup(department.getId(), department.getName(), members);
    }

    // 역할마다 한 행으로 온 것을 사람 단위로 묶는다 (행은 사용자 id 순이라 같은 사람은 붙어 있다)
    private static List<List<DepartmentMemberRow>> groupByUser(List<DepartmentMemberRow> rows) {
        List<List<DepartmentMemberRow>> groups = new ArrayList<>();
        int start = 0;
        for (int i = 1; i <= rows.size(); i++) {
            if (i == rows.size() || !rows.get(i).id().equals(rows.get(start).id())) {
                groups.add(rows.subList(start, i));
                start = i;
            }
        }
        return groups;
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
    // 부서 이름이 바뀌면 그 부서 사용자 전원의 부서 값이 바뀌므로 커밋 뒤 부서 캐시를 통째로 지운다
    @Transactional
    public DepartmentResponse rename(Long id, String name, boolean isAdmin) {
        assertAdmin(isAdmin);
        Department department = find(id);
        String cleaned = name.strip();
        if (cleaned.equals(department.getName())) return DepartmentResponse.from(department);
        // DB 는 대소문자를 가리지 않고 비교한다. 대소문자만 바꾸는 것("Sales" → "sales")은 자기 자신과의 충돌이 아니다
        if (!cleaned.equalsIgnoreCase(department.getName()) && departmentRepository.existsByName(cleaned)) {
            throw new IllegalArgumentException("이미 있는 부서 이름입니다: " + cleaned);
        }
        String old = department.getName();
        department.rename(cleaned);
        departmentRepository.flush();
        userRepository.renameDepartment(old, cleaned);
        postRepository.renameTeam(old, cleaned);
        approvalDocumentRepository.renameStepDepartment(old, cleaned);
        departmentLookup.evictAllAfterCommit();
        return DepartmentResponse.from(department);
    }

    // 사람이 남아 있는 부서는 지울 수 없다 (먼저 다른 부서로 옮기거나 미배정으로)
    @Transactional
    public void delete(Long id, boolean isAdmin) {
        assertAdmin(isAdmin);
        Department department = find(id);
        long members = userRepository.countStaffByDepartment(department.getName(), STAFF_ROLES);
        if (members > 0) {
            throw new IllegalArgumentException("부서에 " + members + "명이 있어 지울 수 없습니다. 먼저 다른 부서로 옮겨주세요.");
        }
        departmentRepository.delete(department);
    }

    // 사용자 부서 배정. departmentId 가 null 이면 미배정. 부서는 직원(직원·팀장·관리자 역할)에게만 준다 —
    // 고객 계정에 부서가 붙으면 조직도에는 안 보이면서 부서 인원으로 잡혀 삭제가 막혔다
    @Transactional
    public void assign(Long userId, Long departmentId, boolean isAdmin) {
        assertAdmin(isAdmin);
        User user = userRepository.findById(userId).orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        if (departmentId != null && !userRoleRepository.existsByUser_IdAndRole_RoleNameIn(userId, STAFF_ROLES)) {
            throw new IllegalArgumentException(STAFF_ONLY_MESSAGE);
        }
        String before = user.getDepartment();
        String after = departmentId == null ? null : find(departmentId).getName();
        user.changeDepartment(after);
        departmentLookup.evictAfterCommit(userId);
        // 팀장이 다른 부서로 옮기면 원래 부서의 팀장 결재가 멈출 수 있어 커밋 뒤 관리자에게 넘긴다
        if (before != null && !before.equals(after) && userRoleRepository.existsByUser_IdAndRole_RoleNameIn(userId, List.of("ROLE_MANAGER"))) {
            eventPublisher.publishEvent(new com.company.cms.domain.approval.service.LeadLeftEvent(before));
        }
    }

    // 관리 기록에 남길 부서 이름 (없으면 "#번호")
    @Transactional(readOnly = true)
    public String nameOf(Long id) {
        return id == null ? "미배정" : departmentRepository.findById(id).map(Department::getName).orElse("#" + id);
    }

    private Department find(Long id) {
        return departmentRepository.findById(id).orElseThrow(() -> new EntityNotFoundException("부서를 찾을 수 없습니다."));
    }

    private static void assertAdmin(boolean isAdmin) {
        if (!isAdmin) throw new AccessDeniedException("관리자만 할 수 있습니다.");
    }
}
