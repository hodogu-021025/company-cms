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
import java.util.Map;
import java.util.Objects;
import java.util.Set;

// 휴가 신청·잔여·2단계 승인(같은 부서 팀장 → 관리자).
// - 팀장·관리자의 신청, 부서가 없거나 (본인 말고) 팀장이 없는 부서 직원의 신청은 관리자 승인만 받는다
// - 한 사람의 신청·승인·반려·취소는 그 사람 행을 잠그고 차례로 처리한다 (연차 이중 차감·중복 신청·승인과 취소의 경합 방지)
// - 연말을 걸친 휴가는 해마다 그 해 연차에서 나눠 뺀다. 최종 승인 때 일수를 그 시점 공휴일로 다시 계산하고 잔여를 다시 본다
// - 1차 승인한 사람은 같은 신청을 최종 승인할 수 없다 (2단계 결재가 1인 결재가 되지 않게)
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
        LocalDate from = LocalDate.of(y, 1, 1);
        LocalDate to = LocalDate.of(y, 12, 31);
        LeaveYearStats stats = leaveRepository.yearStats(userId, from, to, ANNUAL_TYPES);
        // 승인 대기 일수는 그 해 몫만 (연말을 걸친 신청은 해마다 나눠 센다)
        BigDecimal pendingDays = leaveRepository.findPendingAnnualOverlapping(userId, from, to, ANNUAL_TYPES).stream()
                .map(l -> storedDaysByYear(l).getOrDefault(y, BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return new LeaveBalanceResponse(y, balance.getGranted(), balance.getUsed(), pendingDays, stats.pendingCount(), stats.approvedCount(),
                balance.getGranted().subtract(balance.getUsed()).subtract(pendingDays));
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
        Map<Integer, BigDecimal> byYear = LeaveRules.daysByYear(input.type(), start, end);
        BigDecimal days = LeaveRules.daysOf(input.type(), start, end);
        if (days.signum() <= 0) {
            throw new IllegalArgumentException(input.type().isHalfDay() ? "주말·공휴일에는 반차를 신청할 수 없습니다." : "평일이 하루도 없는 기간입니다.");
        }
        // 신청자 행을 잠가 같은 사람의 신청·승인·취소가 동시에 겹치지 않게 한다 (두 탭에서 같은 날짜를 동시에 신청해도 한 건만)
        User user = userRepository.findAndLockById(me.userId())
                .orElseThrow(() -> new EntityNotFoundException("사용자를 찾을 수 없습니다."));
        if (leaveRepository.existsOverlap(me.userId(), start, end, ACTIVE)) {
            throw new IllegalArgumentException("같은 기간에 이미 신청한 휴가가 있습니다.");
        }
        if (input.type().consumesAnnual()) {
            for (Map.Entry<Integer, BigDecimal> year : byYear.entrySet()) {
                BigDecimal remaining = balance(me.userId(), year.getKey()).remaining();
                if (remaining.compareTo(year.getValue()) < 0) {
                    throw new IllegalArgumentException("남은 연차가 부족합니다. (" + year.getKey() + "년 남은 연차 "
                            + remaining.stripTrailingZeros().toPlainString() + "일)");
                }
            }
        }
        // 팀장·관리자의 신청, 그리고 1차 승인할 팀장이 없는 직원(부서 없음·팀장 없는 부서)의 신청은 관리자 승인만 받는다
        LeaveStep first = (me.isManager() || me.isAdmin() || !hasTeamLead(user.getDepartment(), user.getId()))
                ? LeaveStep.ADMIN : LeaveStep.TEAM_LEAD;
        LeaveRequest saved = leaveRepository.save(new LeaveRequest(user, input.type(), start, end, days, input.reason().strip(), first));
        // 결정할 사람과 본인의 알림 카드에 실시간 신호 (LeaveStreamNotifier)
        eventPublisher.publishEvent(new LeaveChangedEvent(user.getId(), user.getDepartment()));
        return LeaveRequestResponse.from(saved, today);
    }

    // 신청자 본인이 취소. 진행 중이면 언제든, 승인된 것은 시작 전에만(연차를 돌려준다)
    @Transactional
    public LeaveRequestResponse cancel(Long id, Long userId) {
        LocalDate today = LocalDate.now(clock);
        LeaveRequest leave = lockOwnerAndFind(id);
        if (!leave.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("본인이 신청한 휴가만 취소할 수 있습니다.");
        }
        if (leave.getStatus() == LeaveStatus.APPROVED) {
            if (!leave.getStartDate().isAfter(today)) {
                throw new IllegalArgumentException("이미 시작된 휴가는 취소할 수 없습니다.");
            }
            if (leave.getType().consumesAnnual()) {
                storedDaysByYear(leave).forEach((year, d) -> balanceOf(userId, year).refund(d));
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
            // 1차 승인한 신청은 다른 관리자가 최종 결정한다 (같은 사람이 두 단계를 모두 결정하지 않게)
            leaveRepository.findPendingByStep(LeaveStep.ADMIN).stream()
                    .filter(l -> l.getTeamLead() == null || !l.getTeamLead().getId().equals(me.userId()))
                    .forEach(result::add);
            // 1차 승인할 팀장이 없는 대기 신청(부서가 없거나 팀장이 없는 부서): 관리자가 바로 결정한다
            Set<String> withTeamLead = userRepository.findDepartmentsWithActiveManager();
            leaveRepository.findPendingByStep(LeaveStep.TEAM_LEAD).stream()
                    .filter(l -> l.getUser().getDepartment() == null || !withTeamLead.contains(l.getUser().getDepartment()))
                    .filter(l -> !l.getUser().getId().equals(me.userId()))
                    .forEach(result::add);
        }
        return result.stream().map(l -> LeaveRequestResponse.from(l, today)).toList();
    }

    @Transactional
    public LeaveRequestResponse approve(Long id, AuthenticatedUser me, String note) {
        LeaveRequest leave = lockOwnerAndFind(id);
        User decider = requireDecider(leave, me);
        LocalDateTime now = LocalDateTime.now(clock);
        boolean finalDecision = leave.getStep() == LeaveStep.ADMIN;
        if (!finalDecision) {
            leave.approveByTeamLead(decider, clean(note), now);
        } else {
            // 신청 뒤 공휴일이 바뀌었을 수 있어 그 시점 기준으로 일수를 다시 계산하고, 잔여도 해마다 다시 본다
            leave.recalculateDays(LeaveRules.daysOf(leave.getType(), leave.getStartDate(), leave.getEndDate()));
            if (leave.getType().consumesAnnual()) {
                Long ownerId = leave.getUser().getId();
                Map<Integer, BigDecimal> byYear = storedDaysByYear(leave);
                for (Map.Entry<Integer, BigDecimal> year : byYear.entrySet()) {
                    LeaveBalance balance = balanceOf(ownerId, year.getKey());
                    BigDecimal left = balance.getGranted().subtract(balance.getUsed());
                    if (left.compareTo(year.getValue()) < 0) {
                        throw new IllegalArgumentException("남은 연차가 부족해 승인할 수 없습니다. (" + year.getKey() + "년 남은 연차 "
                                + left.stripTrailingZeros().toPlainString() + "일)");
                    }
                }
                byYear.forEach((year, d) -> balanceOf(ownerId, year).use(d));
            }
            leave.approveByAdmin(decider, clean(note), now);
        }
        eventPublisher.publishEvent(decidedEvent(leave, decider, me.isAdmin(), true, finalDecision, clean(note)));
        return LeaveRequestResponse.from(leave, now.toLocalDate());
    }

    @Transactional
    public LeaveRequestResponse reject(Long id, AuthenticatedUser me, String note) {
        if (note == null || note.isBlank()) {
            throw new IllegalArgumentException("반려 사유를 적어주세요.");
        }
        LeaveRequest leave = lockOwnerAndFind(id);
        User decider = requireDecider(leave, me);
        LocalDateTime now = LocalDateTime.now(clock);
        boolean finalDecision = leave.getStep() == LeaveStep.ADMIN;
        leave.reject(decider, clean(note), now);
        eventPublisher.publishEvent(decidedEvent(leave, decider, me.isAdmin(), false, finalDecision, clean(note)));
        return LeaveRequestResponse.from(leave, now.toLocalDate());
    }

    // 지금 단계의 결정권자인지: 팀장 단계는 같은 부서 팀장(팀장이 없으면 관리자가 관리자 단계로 넘겨 결정),
    // 관리자 단계는 1차 승인하지 않은 관리자. 본인 신청은 결정할 수 없다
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
            User requester = leave.getUser();
            boolean sameTeamLead = me.isManager() && decider.getDepartment() != null && Objects.equals(decider.getDepartment(), requester.getDepartment());
            if (sameTeamLead) return decider;
            // 1차 승인할 팀장이 없는 신청은 관리자가 관리자 단계로 넘겨 바로 결정한다 (예전 신청이 영원히 대기로 남지 않게)
            if (me.isAdmin() && !hasTeamLead(requester.getDepartment(), requester.getId())) {
                leave.escalateToAdmin();
                return decider;
            }
            // 부서가 비어 있는 팀장은 누구의 팀장인지 알 수 없어 승인할 수 없다 (승인함에도 안 보인다)
            throw new AccessDeniedException("같은 부서 팀장만 1차 승인할 수 있습니다.");
        }
        if (!me.isAdmin()) {
            throw new AccessDeniedException("관리자만 최종 승인할 수 있습니다.");
        }
        if (leave.getTeamLead() != null && leave.getTeamLead().getId().equals(me.userId())) {
            throw new AccessDeniedException("1차 승인한 사람은 최종 승인할 수 없습니다. 다른 관리자가 결정해주세요.");
        }
        return decider;
    }

    private boolean hasTeamLead(String department, Long requesterId) {
        return department != null && userRepository.existsActiveManagerInDepartment(department, requesterId);
    }

    // 신청자 행을 먼저 잠그고 신청을 새로 읽는다. 잠그기 전에 신청을 읽으면 그 사이 바뀐 상태(취소·승인)를 놓친다
    private LeaveRequest lockOwnerAndFind(Long id) {
        Long ownerId = leaveRepository.findOwnerId(id)
                .orElseThrow(() -> new EntityNotFoundException("휴가 신청을 찾을 수 없습니다."));
        userRepository.findAndLockById(ownerId);
        return find(id);
    }

    // 저장된 일수를 해마다 나눈다. 해마다의 몫은 지금 달력으로 세되, 합이 저장된 일수와 같도록 마지막 해에서 맞춘다
    // (승인 뒤 공휴일이 바뀌어도 취소할 때 쓴 만큼만 돌려주게)
    private static Map<Integer, BigDecimal> storedDaysByYear(LeaveRequest leave) {
        Map<Integer, BigDecimal> byYear = new java.util.TreeMap<>(LeaveRules.daysByYear(leave.getType(), leave.getStartDate(), leave.getEndDate()));
        if (byYear.isEmpty()) {
            if (leave.getDays().signum() > 0) byYear.put(leave.getStartDate().getYear(), leave.getDays());
            return byYear;
        }
        BigDecimal sum = byYear.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal diff = leave.getDays().subtract(sum);
        if (diff.signum() != 0) {
            Integer last = ((java.util.TreeMap<Integer, BigDecimal>) byYear).lastKey();
            byYear.put(last, byYear.get(last).add(diff).max(BigDecimal.ZERO));
        }
        return byYear;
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
