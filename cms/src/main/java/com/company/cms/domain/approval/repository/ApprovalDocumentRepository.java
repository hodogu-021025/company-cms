package com.company.cms.domain.approval.repository;

import com.company.cms.domain.approval.entity.ApprovalDocument;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ApprovalDocumentRepository extends JpaRepository<ApprovalDocument, Long> {

    // 상신·결재·회수·수정은 문서를 잠그고 읽어 겹친 요청이 한 번만 처리되게 한다
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM ApprovalDocument d WHERE d.id = :id")
    Optional<ApprovalDocument> findForUpdate(@Param("id") Long id);

    // 결재 대기: 지금 단계가 내 차례인 진행 중 문서.
    //  - 팀장 단계: 그 부서의 팀장이면. 그 부서에 사용 중인 팀장이 없으면(leadDepartments 에 없으면) 관리자가 대신 결재한다
    //  - 관리자 단계: 관리자이고 앞 단계를 내가 결재하지 않았으면 (한 사람이 두 단계를 모두 결재하지 않게)
    //  자기 문서는 결재하지 않는다
    String PENDING = """
            FROM ApprovalDocument d JOIN d.steps s
            WHERE d.status = com.company.cms.domain.approval.entity.ApprovalStatus.IN_PROGRESS
              AND s.stepOrder = d.currentStep AND d.drafterId <> :me
              AND ((s.role = com.company.cms.domain.approval.entity.ApprovalStepRole.TEAM_LEAD
                    AND ((:manager = true AND s.department = :department) OR (:admin = true AND s.department NOT IN :leadDepartments)))
                OR (s.role = com.company.cms.domain.approval.entity.ApprovalStepRole.ADMIN AND :admin = true
                    AND NOT EXISTS (SELECT 1 FROM ApprovalStep p WHERE p.document = d AND p.deciderId = :me)))
            """;

    @Query(value = "SELECT d " + PENDING + " ORDER BY d.submittedAt DESC, d.id DESC", countQuery = "SELECT COUNT(d) " + PENDING)
    Page<ApprovalDocument> findPending(@Param("me") Long me, @Param("manager") boolean manager, @Param("admin") boolean admin,
                                       @Param("department") String department, @Param("leadDepartments") Collection<String> leadDepartments,
                                       Pageable pageable);

    @Query("SELECT COUNT(d) " + PENDING)
    long countPending(@Param("me") Long me, @Param("manager") boolean manager, @Param("admin") boolean admin,
                      @Param("department") String department, @Param("leadDepartments") Collection<String> leadDepartments);

    // 기안함: 내가 쓴 문서 전부 (최근에 고치거나 상신한 것이 먼저)
    Page<ApprovalDocument> findByDrafterIdOrderByUpdatedAtDescIdDesc(Long drafterId, Pageable pageable);

    // 참조함: 나를 참조자로 붙여 상신한 문서
    @Query(value = """
            SELECT d FROM ApprovalDocument d JOIN d.ccs c
            WHERE c.userId = :me AND d.status <> com.company.cms.domain.approval.entity.ApprovalStatus.DRAFT
              AND d.status <> com.company.cms.domain.approval.entity.ApprovalStatus.WITHDRAWN
            ORDER BY d.submittedAt DESC, d.id DESC""",
            countQuery = """
            SELECT COUNT(d) FROM ApprovalDocument d JOIN d.ccs c
            WHERE c.userId = :me AND d.status <> com.company.cms.domain.approval.entity.ApprovalStatus.DRAFT
              AND d.status <> com.company.cms.domain.approval.entity.ApprovalStatus.WITHDRAWN""")
    Page<ApprovalDocument> findCc(@Param("me") Long me, Pageable pageable);

    // 완료함: 내가 결재(승인·반려)한 문서
    @Query(value = """
            SELECT d FROM ApprovalDocument d
            WHERE EXISTS (SELECT 1 FROM ApprovalStep s WHERE s.document = d AND s.deciderId = :me)
            ORDER BY d.id DESC""",
            countQuery = "SELECT COUNT(d) FROM ApprovalDocument d WHERE EXISTS (SELECT 1 FROM ApprovalStep s WHERE s.document = d AND s.deciderId = :me)")
    Page<ApprovalDocument> findDecidedBy(@Param("me") Long me, Pageable pageable);

    boolean existsByDrafterId(Long drafterId);

    // 부서 이름이 바뀌면 아직 결재하지 않은 팀장 단계의 부서도 따라간다 (DepartmentService.rename). 결재가 끝난 단계는 그때 이름을 남긴다
    @Modifying(clearAutomatically = true)
    @Query("UPDATE ApprovalStep s SET s.department = :to WHERE s.department = :from AND s.decision IS NULL")
    int renameStepDepartment(@Param("from") String from, @Param("to") String to);

    // 해마다 1번부터 매기는 문서번호. 한 문장으로 올리고 LAST_INSERT_ID 로 받아 동시에 상신해도 겹치지 않는다
    @Modifying
    @Query(value = """
            INSERT INTO approval_doc_counters (year, last_no) VALUES (:year, LAST_INSERT_ID(1))
            ON DUPLICATE KEY UPDATE last_no = LAST_INSERT_ID(last_no + 1)""", nativeQuery = true)
    int bumpDocCounter(@Param("year") int year);

    @Query(value = "SELECT LAST_INSERT_ID()", nativeQuery = true)
    long lastInsertId();

    // ── 결재할 사람 찾기 (알림 받을 사람, 결재선 만들기) ──

    // 그 부서의 사용 중인 팀장 (기안자 말고)
    @Query("""
            SELECT DISTINCT u.id FROM User u JOIN u.userRoles ur
            WHERE ur.role.roleName = 'ROLE_MANAGER' AND u.department = :department AND u.id <> :excludeUserId
              AND u.status = com.company.cms.domain.user.entity.UserStatus.ACTIVE""")
    List<Long> findActiveManagerIds(@Param("department") String department, @Param("excludeUserId") Long excludeUserId);

    // 사용 중인 관리자
    @Query("""
            SELECT DISTINCT u.id FROM User u JOIN u.userRoles ur
            WHERE ur.role.roleName = 'ROLE_ADMIN' AND u.status = com.company.cms.domain.user.entity.UserStatus.ACTIVE""")
    List<Long> findActiveAdminIds();

    // 그 부서의 팀장 단계에서 결재를 기다리는 진행 중 문서 (팀장이 빠졌을 때 관리자에게 넘길 것)
    @Query("""
            SELECT d FROM ApprovalDocument d JOIN d.steps s
            WHERE d.status = com.company.cms.domain.approval.entity.ApprovalStatus.IN_PROGRESS
              AND s.stepOrder = d.currentStep
              AND s.role = com.company.cms.domain.approval.entity.ApprovalStepRole.TEAM_LEAD
              AND s.department = :department""")
    List<ApprovalDocument> findWaitingAtLeadStep(@Param("department") String department);

    // 참조자 후보 목록 (작성 화면): 사용 중인 직원·팀장·관리자 전부, 부서 없는 사람도. 부서·이름 순
    @Query("""
            SELECT DISTINCT new com.company.cms.domain.approval.dto.ApprovalCcCandidate(u.id, u.fullName, u.department)
            FROM User u JOIN u.userRoles ur
            WHERE ur.role.roleName IN ('ROLE_EMPLOYEE', 'ROLE_MANAGER', 'ROLE_ADMIN')
              AND u.status = com.company.cms.domain.user.entity.UserStatus.ACTIVE
            ORDER BY u.department, u.fullName""")
    List<com.company.cms.domain.approval.dto.ApprovalCcCandidate> findCcCandidates();

    // 참조자로 붙일 수 있는 사람: 사용 중인 직원·팀장·관리자
    @Query("""
            SELECT DISTINCT new com.company.cms.domain.approval.dto.ApprovalPerson(u.id, u.fullName)
            FROM User u JOIN u.userRoles ur
            WHERE u.id IN :ids AND ur.role.roleName IN ('ROLE_EMPLOYEE', 'ROLE_MANAGER', 'ROLE_ADMIN')
              AND u.status = com.company.cms.domain.user.entity.UserStatus.ACTIVE""")
    List<com.company.cms.domain.approval.dto.ApprovalPerson> findActiveStaff(@Param("ids") Collection<Long> ids);
}
