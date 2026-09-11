package com.company.cms.domain.schedule.service;

import com.company.cms.domain.schedule.dto.ScheduleRequest;
import com.company.cms.domain.schedule.dto.ScheduleResponse;
import com.company.cms.domain.schedule.entity.Schedule;
import com.company.cms.domain.schedule.entity.ScheduleType;
import com.company.cms.domain.schedule.repository.ScheduleRepository;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ScheduleService {

    // 한 번에 조회할 수 있는 최대 기간 (월간 달력 + 앞뒤 여백)
    private static final int MAX_RANGE_DAYS = 62;

    private final ScheduleRepository scheduleRepository;
    private final UserRepository userRepository;

    public List<ScheduleResponse> listBetween(LocalDate from, LocalDate to, Long requesterId, boolean isAdmin) {
        if (to.isBefore(from)) {
            throw new IllegalArgumentException("종료일이 시작일보다 앞설 수 없습니다.");
        }
        if (ChronoUnit.DAYS.between(from, to) > MAX_RANGE_DAYS) {
            throw new IllegalArgumentException("한 번에 " + MAX_RANGE_DAYS + "일까지만 조회할 수 있습니다.");
        }
        return scheduleRepository.findVisibleBetween(from, to, requesterId, ScheduleType.PERSONAL).stream()
                .map(schedule -> ScheduleResponse.from(schedule, requesterId, isAdmin))
                .toList();
    }

    @Transactional
    public ScheduleResponse create(ScheduleRequest request, Long requesterId, boolean isAdmin) {
        User owner = userRepository.findById(requesterId)
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        Schedule schedule = scheduleRepository.save(new Schedule(
                owner, request.date(), request.startHour(), request.endHour(), request.type(), request.title(), request.description()));
        return ScheduleResponse.from(schedule, requesterId, isAdmin);
    }

    @Transactional
    public ScheduleResponse update(Long id, ScheduleRequest request, Long requesterId, boolean isAdmin) {
        Schedule schedule = findEditable(id, requesterId, isAdmin);
        schedule.update(request.date(), request.startHour(), request.endHour(), request.type(), request.title(), request.description());
        return ScheduleResponse.from(schedule, requesterId, isAdmin);
    }

    @Transactional
    public void delete(Long id, Long requesterId, boolean isAdmin) {
        scheduleRepository.delete(findEditable(id, requesterId, isAdmin));
    }

    // 남의 개인 일정은 존재조차 알 수 없게 404 로, 남의 팀·기타 일정을 고치려 하면 403 으로 답한다.
    private Schedule findEditable(Long id, Long requesterId, boolean isAdmin) {
        Schedule schedule = scheduleRepository.findByIdWithOwner(id)
                .orElseThrow(() -> new EntityNotFoundException("일정을 찾을 수 없습니다."));
        if (!isAdmin && !schedule.isVisibleTo(requesterId)) {
            throw new EntityNotFoundException("일정을 찾을 수 없습니다.");
        }
        if (!isAdmin && !schedule.isOwnedBy(requesterId)) {
            throw new AccessDeniedException("본인이 등록한 일정만 수정·삭제할 수 있습니다.");
        }
        return schedule;
    }
}
