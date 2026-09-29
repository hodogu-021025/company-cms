package com.company.cms.domain.leave.service;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.leave.LeaveRules;
import com.company.cms.domain.leave.dto.LeaveBalanceResponse;
import com.company.cms.domain.leave.dto.LeaveRequestInput;
import com.company.cms.domain.leave.dto.LeaveRequestResponse;
import com.company.cms.domain.leave.dto.LeaveYearStats;
import com.company.cms.domain.leave.entity.LeaveBalance;
import com.company.cms.domain.leave.entity.LeaveBalanceId;
import com.company.cms.domain.leave.entity.LeaveRequest;
import com.company.cms.domain.leave.entity.LeaveStatus;
import com.company.cms.domain.leave.entity.LeaveStep;
import com.company.cms.domain.leave.entity.LeaveType;
import com.company.cms.domain.leave.event.LeaveChangedEvent;
import com.company.cms.domain.leave.event.LeaveDecidedEvent;
import com.company.cms.domain.leave.repository.LeaveBalanceRepository;
import com.company.cms.domain.leave.repository.LeaveRequestRepository;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.company.cms.domain.leave.dto.LeaveCalendarEntry;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;

// 휴가 신청·잔여·2단계 승인(같은 부서 팀장 → 관리자).
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class LeaveService {

    public static final int PAGE_SIZE = 10;
    // 일정표 달력 한 화면(6주)에 앞뒤 여유를 둔 상한
    public static final int MAX_CALENDAR_DAYS = 62;
    private static final List<LeaveStatus> ACTIVE = List.of(LeaveStatus.PENDING, LeaveStatus.APPROVED);
    private static final List<LeaveType> ANNUAL_TYPES = Arrays.stream(LeaveType.values()).filter(LeaveType::consumesAnnual).toList();

    private final LeaveRequestRepository leaveRepository;
    private final LeaveBalanceRepository balanceRepository;
    private final UserRepository userRepository;
    private final com.company.cms.domain.user.service.UserDepartmentLookup departmentLookup;
    private final Clock clock;
    private final ApplicationEventPublisher eventPublisher;

    // 연차 잔여. 쿼리 2개: 잔여 행 + 그 해 집계. 그 해 행이 아직 없으면 기본 부여일수로 보여 주기만 하고 만들지는 않는다
    // (조회가 쓰기 트랜잭션이 되지 않게). 행은 승인·취소로 연차를 실제로 쓰거나 돌려줄 때 balanceOf 가 만든다
    public LeaveBalanceResponse balance(Long userId, Integer year) {
        int y = year == null ? LocalDate.now(clock).getYear() : year;
        LeaveBalance balance = balanceRepository.findById(new LeaveBalanceId(userId, y))
                .orElseGet(() -> new LeaveBalance(userId, y, LeaveRules.DEFAULT_ANNUAL_DAYS));
        LeaveYearStats stats = leaveRepository.yearStats(userId, LocalDate.of(y, 1, 1), LocalDate.of(y, 12, 31), ANNUAL_TYPES);
        return new LeaveBalanceResponse(y, balance.getGranted(), balance.getUsed(), stats.pendingDays(), stats.pendingCount(), stats.approvedCount(),
                balance.getGranted().subtract(balance.getUsed()).subtract(stats.pendingDays()));
    }

    public PageResponse<LeaveRequestResponse> myRequests(Long userId, int page) {
        LocalDate today = LocalDate.now(clock);
        return PageResponse.from(leaveRepository.findMine(userId, PageRequest.of(Math.max(page, 0), PAGE_SIZE)), l -> LeaveRequestResponse.from(l, today));
    }

    // 일정표 달력에 얹을 휴가. 내 것(대기·승인)과 같은 부서 사람의 승인된 것을 쿼리 두 번(사용자 1, 휴가 1)으로 읽는다.
    // 한 번에 볼 수 있는 기간은 달력 한 화면(6주)을 조금 넘는 정도로 제한한다
    public List<LeaveCalendarEntry> calendar(Long userId, boolean isAdmin, LocalDate from, LocalDate to) {
        if (to.isBefore(from)) {
            throw new IllegalArgumentException("기간이 올바르지 않습니다.");
        }
        if (ChronoUnit.DAYS.between(from, to) > MAX_CALENDAR_DAYS) {
            throw new IllegalArgumentException("한 번에 볼 수 있는 기간은 " + MAX_CALENDAR_DAYS + "일까지입니다.");
        }
        // 관리자는 부서와 상관없이 승인된 휴가를 모두 본다 (결재는 이미 전사를 보므로 달력만 맞춘다)
        List<LeaveRequest> found;
        if (isAdmin) {
            found = leaveRepository.findCalendarForAdminBetween(userId, from, to);
        } else {
            // 부서 이름은 캐시에서 (달력을 옮길 때마다 사용자 행을 읽지 않는다)
            String department = departmentLookup.departmentOf(userId);
            found = leaveRepository.findCalendarBetween(userId, department, from, to);
        }
        return found.stream().map(l -> LeaveCalendarEntry.of(l, userId)).toList();
    }

    // 내가 낸 진행 중 신청 (인트라넷 알림 카드의 승인 현황). 쿼리 한 번
    public List<LeaveRequestResponse> myPending(Long userId) {
        LocalDate today = LocalDate.now(clock);
        return leaveRepository.findMyPending(userId).stream().map(l -> LeaveRequestResponse.from(l, today)).toList();
    }

    @Transactional
    public LeaveRequestResponse request(AuthenticatedUser me, LeaveRequestInput input) {
        LocalDate today = LocalDate.now(clock);
        LocalDate start = input.startDate();
        LocalDate end = input.type().isHalfDay() ? start : (input.endDate() == null ? start : input.endDate());
        if (end.isBefore(start)) {
            throw new IllegalArgumentException("종료일이 시작일보다 앞설 수 없습니다.");
        }
        if (input.type().isHalfDay() && input.endDate() != null && !input.endDate().equals(start)) {
            throw new IllegalArgumentException("반차는 하루만 신청할 수 있습니다.");
        }
        if (start.isBefore(today.minusDays(LeaveRules.MAX_DAYS_BACK))) {
            throw new IllegalArgumentException("지난 " + LeaveRules.MAX_DAYS_BACK + "일 안의 날짜만 신청할 수 있습니다.");
        }
        if (ChronoUnit.DAYS.between(start, end) >= LeaveRules.MAX_RANGE_DAYS) {
            throw new IllegalArgumentException("한 번에 " + LeaveRules.MAX_RANGE_DAYS + "일까지만 신청할 수 있습니다.");
        }
        BigDecimal days = LeaveRules.daysOf(input.type(), start, end);
        if (days.signum() <= 0) {
            throw new IllegalArgumentException("평일이 하루도 없는 기간입니다.");
        }
        if (leaveRepository.existsOverlap(me.userId(), start, end, ACTIVE)) {
            throw new IllegalArgumentException("같은 기간에 이미 신청한 휴가가 있습니다.");
        }
        if (input.type().consumesAnnual()) {
            BigDecimal remaining = balance(me.userId(), start.getYear()).remaining();
            if (remaining.compareTo(days) < 0) {
                throw new IllegalArgumentException("남은 연차가 부족합니다. (남은 연차 " + remaining.stripTrailingZeros().toPlainString() + "일)");
            }
        }
        User user = userRepository.findById(me.userId())
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        // 팀장·관리자의 신청은 팀장 단계를 건너뛰고 관리자 승인만 받는다
        LeaveStep first = (me.isManager() || me.isAdmin()) ? LeaveStep.ADMIN : LeaveStep.TEAM_LEAD;
        LeaveRequest saved = leaveRepository.save(new LeaveRequest(user, input.type(), start, end, days, input.reason().strip(), first));
        // 결정할 사람과 본인의 알림 카드에 실시간 신호 (LeaveStreamNotifier)
        eventPublisher.publishEvent(new LeaveChangedEvent(user.getId(), user.getDepartment()));
        return LeaveRequestResponse.from(saved, today);
    }

    // 신청자 본인이 취소. 진행 중이면 언제든, 승인된 것은 시작 전에만(연차를 돌려준다)
    @Transactional
    public LeaveRequestResponse cancel(Long id, Long userId) {
        LocalDate today = LocalDate.now(clock);
        LeaveRequest leave = find(id);
        if (!leave.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("본인이 신청한 휴가만 취소할 수 있습니다.");
        }
        if (leave.getStatus() == LeaveStatus.APPROVED) {
            if (!leave.getStartDate().isAfter(today)) {
                throw new IllegalArgumentException("이미 시작된 휴가는 취소할 수 없습니다.");
            }
            if (leave.getType().consumesAnnual()) {
                balanceOf(userId, leave.getStartDate().getYear()).refund(leave.getDays());
            }
        } else if (!leave.isPending()) {
            throw new IllegalArgumentException("이미 끝난 신청입니다.");
        }
        leave.cancel();
        eventPublisher.publishEvent(new LeaveChangedEvent(userId, leave.getUser().getDepartment()));
        return LeaveRequestResponse.from(leave, today);
    }

    // 내 차례인 신청: 팀장이면 같은 부서의 팀장 단계 신청, 관리자면 관리자 단계 신청 (둘 다면 둘 다)
    public List<LeaveRequestResponse> approvals(AuthenticatedUser me) {
        LocalDate today = LocalDate.now(clock);
        List<LeaveRequest> result = new ArrayList<>();
        if (me.isManager()) {
            // 알림 카드가 자주 부르므로 부서는 캐시에서 (사용자 행을 읽지 않는다)
            String department = departmentLookup.departmentOf(me.userId());
            if (department != null) {
                leaveRepository.findPendingByStepAndDepartment(LeaveStep.TEAM_LEAD, department).stream()
                        .filter(l -> !l.getUser().getId().equals(me.userId()))
                        .forEach(result::add);
            }
        }
        if (me.isAdmin()) {
            result.addAll(leaveRepository.findPendingByStep(LeaveStep.ADMIN));
        }
        return result.stream().map(l -> LeaveRequestResponse.from(l, today)).toList();
    }

    @Transactional
    public LeaveRequestResponse approve(Long id, AuthenticatedUser me, String note) {
        LeaveRequest leave = find(id);
        User decider = requireDecider(leave, me);
        LocalDateTime now = LocalDateTime.now(clock);
        boolean finalDecision = leave.getStep() == LeaveStep.ADMIN;
        if (!finalDecision) {
            leave.approveByTeamLead(decider, clean(note), now);
        } else {
            leave.approveByAdmin(decider, clean(note), now);
            if (leave.getType().consumesAnnual()) {
                balanceOf(leave.getUser().getId(), leave.getStartDate().getYear()).use(leave.getDays());
            }
        }
        eventPublisher.publishEvent(decidedEvent(leave, decider, me.isAdmin(), true, finalDecision, clean(note)));
        return LeaveRequestResponse.from(leave, now.toLocalDate());
    }

    @Transactional
    public LeaveRequestResponse reject(Long id, AuthenticatedUser me, String note) {
        if (note == null || note.isBlank()) {
            throw new IllegalArgumentException("반려 사유를 적어주세요.");
        }
        LeaveRequest leave = find(id);
        User decider = requireDecider(leave, me);
        LocalDateTime now = LocalDateTime.now(clock);
        boolean finalDecision = leave.getStep() == LeaveStep.ADMIN;
        leave.reject(decider, clean(note), now);
        eventPublisher.publishEvent(decidedEvent(leave, decider, me.isAdmin(), false, finalDecision, clean(note)));
        return LeaveRequestResponse.from(leave, now.toLocalDate());
    }

    // 지금 단계의 결정권자인지: 팀장 단계는 같은 부서 팀장, 관리자 단계는 관리자. 본인 신청은 결정할 수 없다
    private User requireDecider(LeaveRequest leave, AuthenticatedUser me) {
        if (!leave.isPending()) {
            throw new IllegalArgumentException("이미 처리된 신청입니다.");
        }
        if (leave.getUser().getId().equals(me.userId())) {
            throw new AccessDeniedException("본인이 신청한 휴가는 직접 승인·반려할 수 없습니다.");
        }
        User decider = userRepository.findById(me.userId())
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        if (leave.getStep() == LeaveStep.TEAM_LEAD) {
            // 부서가 비어 있는 팀장은 누구의 팀장인지 알 수 없어 승인할 수 없다 (승인함에도 안 보인다)
            if (!me.isManager() || decider.getDepartment() == null || !Objects.equals(decider.getDepartment(), leave.getUser().getDepartment())) {
                throw new AccessDeniedException("같은 부서 팀장만 1차 승인할 수 있습니다.");
            }
        } else if (!me.isAdmin()) {
            throw new AccessDeniedException("관리자만 최종 승인할 수 있습니다.");
        }
        return decider;
    }

    private LeaveBalance balanceOf(Long userId, int year) {
        return balanceRepository.findById(new LeaveBalanceId(userId, year))
                .orElseGet(() -> balanceRepository.save(new LeaveBalance(userId, year, LeaveRules.DEFAULT_ANNUAL_DAYS)));
    }

    private LeaveRequest find(Long id) {
        return leaveRepository.findDetail(id)
                .orElseThrow(() -> new EntityNotFoundException("휴가 신청을 찾을 수 없습니다."));
    }

    // "2" / "0.5"
    private static String daysOf(LeaveRequest l) {
        return l.getDays().stripTrailingZeros().toPlainString();
    }

    private static LeaveDecidedEvent decidedEvent(LeaveRequest leave, User decider, boolean deciderIsAdmin, boolean approved, boolean finalDecision, String note) {
        User requester = leave.getUser();
        // 팀장 단계가 없었던 신청: 관리자 단계에서 결정됐는데 팀장 승인 기록이 없다
        boolean teamLeadSkipped = finalDecision && leave.getTeamLead() == null;
        return new LeaveDecidedEvent(leave.getId(), requester.getId(), requester.getFullName(), requester.getDepartment(),
                leave.getType().label(), leave.getStartDate(), leave.getEndDate(), daysOf(leave), leave.getReason(),
                decider.getFullName(), deciderIsAdmin, approved, finalDecision, note,
                teamLeadSkipped, leave.getTeamLead() == null ? null : leave.getTeamLead().getFullName());
    }

    private static String clean(String note) {
        return note == null || note.isBlank() ? null : note.strip();
    }
}
