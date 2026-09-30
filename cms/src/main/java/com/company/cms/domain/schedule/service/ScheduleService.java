package com.company.cms.domain.schedule.service;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.schedule.dto.ScheduleRequest;
import com.company.cms.domain.schedule.dto.ScheduleResponse;
import com.company.cms.domain.schedule.entity.Schedule;
import com.company.cms.domain.schedule.entity.ScheduleType;
import com.company.cms.domain.schedule.repository.ScheduleRepository;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.service.UserDepartmentLookup;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Objects;

// 일정 공개·수정 규칙
// - 보기: 개인 일정은 작성자만(관리자도 남의 것은 못 본다), 팀 일정은 작성자와 같은 부서만(관리자는 모든 부서), 회사 일정은 직원 전체
// - 등록: 회사 일정은 관리자만 등록하거나 회사 일정으로 바꿀 수 있다
// - 수정·삭제: 본인 / 같은 부서 팀장은 팀원의 팀 일정 / 관리자는 팀·회사 일정. 남의 개인 일정은 누구도 건드리지 못한다
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ScheduleService {

    // 한 번에 조회할 수 있는 최대 기간 (월간 달력 + 앞뒤 여백)
    private static final int MAX_RANGE_DAYS = 62;

    public static final String NOT_FOUND_MESSAGE = "일정을 찾을 수 없습니다.";
    public static final String COMPANY_ADMIN_ONLY_MESSAGE = "회사일정은 관리자만 등록·수정할 수 있습니다.";
    public static final String NOT_EDITABLE_MESSAGE = "이 일정을 수정·삭제할 권한이 없습니다.";
    public static final String NO_PERSONAL_FOR_OTHERS_MESSAGE = "다른 사람의 일정을 개인일정으로 바꿀 수 없습니다.";

    private final ScheduleRepository scheduleRepository;
    private final UserRepository userRepository;
    private final UserDepartmentLookup departmentLookup;

    // 요청자: 역할과 부서 (부서는 토큰에 없어 캐시된 조회로 읽는다)
    private record Viewer(Long userId, boolean admin, boolean manager, String department) {
    }

    private Viewer viewerOf(AuthenticatedUser user) {
        return new Viewer(user.userId(), user.isAdmin(), user.isManager(), departmentLookup.departmentOf(user.userId()));
    }

    private static boolean sameTeam(Schedule schedule, Viewer viewer) {
        return viewer.department() != null && Objects.equals(schedule.getOwner().getDepartment(), viewer.department());
    }

    private static boolean isVisible(Schedule schedule, Viewer viewer) {
        if (schedule.isOwnedBy(viewer.userId())) return true;
        return switch (schedule.getType()) {
            case PERSONAL -> false;
            case TEAM -> viewer.admin() || sameTeam(schedule, viewer);
            case COMPANY -> true;
        };
    }

    private static boolean canEdit(Schedule schedule, Viewer viewer) {
        if (schedule.isOwnedBy(viewer.userId())) return true;
        return switch (schedule.getType()) {
            case PERSONAL -> false;
            case TEAM -> viewer.admin() || (viewer.manager() && sameTeam(schedule, viewer));
            case COMPANY -> viewer.admin();
        };
    }

    private static ScheduleResponse toResponse(Schedule schedule, Viewer viewer) {
        return ScheduleResponse.from(schedule, canEdit(schedule, viewer));
    }

    public List<ScheduleResponse> listBetween(LocalDate from, LocalDate to, AuthenticatedUser user) {
        if (to.isBefore(from)) {
            throw new IllegalArgumentException("종료일이 시작일보다 앞설 수 없습니다.");
        }
        if (ChronoUnit.DAYS.between(from, to) > MAX_RANGE_DAYS) {
            throw new IllegalArgumentException("한 번에 " + MAX_RANGE_DAYS + "일까지만 조회할 수 있습니다.");
        }
        Viewer viewer = viewerOf(user);
        return scheduleRepository.findVisibleBetween(from, to, viewer.userId(), viewer.department(), viewer.admin()).stream()
                .map(schedule -> toResponse(schedule, viewer))
                .toList();
    }

    @Transactional
    public ScheduleResponse create(ScheduleRequest request, AuthenticatedUser user) {
        Viewer viewer = viewerOf(user);
        if (request.type() == ScheduleType.COMPANY && !viewer.admin()) {
            throw new AccessDeniedException(COMPANY_ADMIN_ONLY_MESSAGE);
        }
        User owner = userRepository.findById(viewer.userId())
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        Schedule schedule = scheduleRepository.save(new Schedule(
                owner, request.date(), request.startHour(), request.endHour(), request.type(), request.title(), request.description()));
        return toResponse(schedule, viewer);
    }

    @Transactional
    public ScheduleResponse update(Long id, ScheduleRequest request, AuthenticatedUser user) {
        Viewer viewer = viewerOf(user);
        Schedule schedule = findEditable(id, viewer);
        // 회사 일정으로 바꾸는 것은 관리자만 (회사 일정을 고치는 것은 findEditable 이 이미 관리자·작성자로 거른다)
        if (request.type() == ScheduleType.COMPANY && schedule.getType() != ScheduleType.COMPANY && !viewer.admin()) {
            throw new AccessDeniedException(COMPANY_ADMIN_ONLY_MESSAGE);
        }
        // 남의 일정을 개인 일정으로 바꾸면 작성자만 보게 되어 고친 사람도 못 보게 된다
        if (request.type() == ScheduleType.PERSONAL && !schedule.isOwnedBy(viewer.userId())) {
            throw new AccessDeniedException(NO_PERSONAL_FOR_OTHERS_MESSAGE);
        }
        schedule.update(request.date(), request.startHour(), request.endHour(), request.type(), request.title(), request.description());
        return toResponse(schedule, viewer);
    }

    @Transactional
    public void delete(Long id, AuthenticatedUser user) {
        scheduleRepository.delete(findEditable(id, viewerOf(user)));
    }

    // 볼 수 없는 일정(남의 개인 일정, 다른 부서의 팀 일정)은 존재조차 알 수 없게 404 로,
    // 보이지만 고칠 권한이 없으면 403 으로 답한다.
    private Schedule findEditable(Long id, Viewer viewer) {
        Schedule schedule = scheduleRepository.findByIdWithOwner(id)
                .orElseThrow(() -> new EntityNotFoundException(NOT_FOUND_MESSAGE));
        if (!isVisible(schedule, viewer)) {
            throw new EntityNotFoundException(NOT_FOUND_MESSAGE);
        }
        if (!canEdit(schedule, viewer)) {
            throw new AccessDeniedException(NOT_EDITABLE_MESSAGE);
        }
        return schedule;
    }
}
